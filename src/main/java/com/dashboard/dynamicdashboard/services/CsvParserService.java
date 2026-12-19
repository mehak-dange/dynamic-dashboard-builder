package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.enums.ColumnDataType;
import com.dashboard.dynamicdashboard.exceptions.CsvParsingException;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;

@Service
public class CsvParserService {

    private static final long MAX_FILE_BYTES = 10L * 1024 * 1024;
    private static final int MAX_COLUMNS = 100;
    private static final int MAX_ROWS = 25_000;

    private static final Set<String> NULL_PLACEHOLDERS = Set.of("n/a", "null", "none", "-", "--");

    private static final List<DateTimeFormatter> DATE_FORMATTERS = List.of(
            DateTimeFormatter.ISO_LOCAL_DATE,
            DateTimeFormatter.ofPattern("yyyy/MM/dd"),
            DateTimeFormatter.ofPattern("dd-MM-yyyy"),
            DateTimeFormatter.ofPattern("MM/dd/yyyy"),
            DateTimeFormatter.ofPattern("dd/MM/yyyy")
    );

    public record ParsedColumn(
            String originalName,
            String normalizedName,
            int index,
            ColumnDataType dataType,
            boolean nullable,
            boolean numeric,
            boolean categorical,
            boolean dateCompatible
    ) {
    }

    public record ParsedCell(
            String textValue,
            BigDecimal numericValue,
            LocalDate dateValue,
            Boolean booleanValue
    ) {
    }

    public record ParsedCsvResult(
            String safeFileName,
            List<ParsedColumn> columns,
            List<List<ParsedCell>> rows
    ) {
    }

    public ParsedCsvResult parse(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new CsvParsingException("Uploaded file is empty");
        }
        if (file.getSize() > MAX_FILE_BYTES) {
            throw new CsvParsingException("Uploaded file exceeds maximum size of 10 MB");
        }

        String safeName = extractSafeSupportedFileName(file.getOriginalFilename());
        if (safeName.toLowerCase(Locale.ROOT).endsWith(".xlsx")) {
            return parseExcel(file, safeName);
        }
        return parseCsv(file, safeName);
    }

    private ParsedCsvResult parseCsv(MultipartFile file, String safeName) {
        try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(file.getInputStream(), StandardCharsets.UTF_8))) {

            reader.mark(1);
            int firstChar = reader.read();
            if (firstChar != -1 && firstChar != '\uFEFF') {
                reader.reset();
            }

            CSVFormat format = CSVFormat.DEFAULT.builder()
                    .setHeader()
                    .setSkipHeaderRecord(true)
                    .setIgnoreEmptyLines(true)
                    .setTrim(true)
                    .build();

            try (CSVParser parser = format.parse(reader)) {
                List<String> rawHeaders = parser.getHeaderNames();
                if (rawHeaders == null || rawHeaders.isEmpty()) {
                    throw new CsvParsingException("CSV file must contain a valid header row");
                }
                if (rawHeaders.size() > MAX_COLUMNS) {
                    throw new CsvParsingException("CSV exceeds maximum supported column limit of " + MAX_COLUMNS);
                }

                List<String> normalizedHeaders = validateAndNormalizeHeaders(rawHeaders);
                List<List<String>> rawRows = new ArrayList<>();

                for (CSVRecord record : parser) {
                    if (record.size() != rawHeaders.size()) {
                        throw new CsvParsingException(
                                "Malformed CSV row at line " + record.getRecordNumber()
                                        + ": expected " + rawHeaders.size() + " columns but found " + record.size()
                        );
                    }
                    if (rawRows.size() >= MAX_ROWS) {
                        throw new CsvParsingException("CSV exceeds maximum row limit of " + MAX_ROWS);
                    }
                    List<String> values = new ArrayList<>(rawHeaders.size());
                    for (int i = 0; i < rawHeaders.size(); i++) {
                        String val = record.get(i);
                        values.add(val == null || val.isBlank() ? null : val.trim());
                    }
                    rawRows.add(values);
                }

                if (rawRows.isEmpty()) {
                    throw new CsvParsingException("CSV file contains headers but no data rows");
                }

                List<ParsedColumn> columns = inferColumns(rawHeaders, normalizedHeaders, rawRows);
                List<List<ParsedCell>> typedRows = convertRows(columns, rawRows);
                return new ParsedCsvResult(safeName, columns, typedRows);
            }
        } catch (CsvParsingException ex) {
            throw ex;
        } catch (IOException | IllegalArgumentException ex) {
            throw new CsvParsingException("Failed to parse CSV file: " + ex.getMessage());
        }
    }

    private ParsedCsvResult parseExcel(MultipartFile file, String safeName) {
        try (InputStream is = file.getInputStream();
             XSSFWorkbook workbook = new XSSFWorkbook(is)) {

            if (workbook.getNumberOfSheets() == 0) {
                throw new CsvParsingException("Excel workbook contains no worksheets");
            }

            Sheet sheet = workbook.getSheetAt(0);
            Iterator<Row> rowIterator = sheet.rowIterator();
            Row headerRow = null;
            while (rowIterator.hasNext()) {
                Row candidate = rowIterator.next();
                if (!isExcelRowBlank(candidate)) {
                    headerRow = candidate;
                    break;
                }
            }

            if (headerRow == null) {
                throw new CsvParsingException("Excel worksheet must contain a valid header row");
            }

            FormulaEvaluator evaluator = workbook.getCreationHelper().createFormulaEvaluator();
            DataFormatter formatter = new DataFormatter(Locale.US);

            int colCount = headerRow.getLastCellNum();
            if (colCount <= 0) {
                throw new CsvParsingException("Excel header row is empty");
            }
            if (colCount > MAX_COLUMNS) {
                throw new CsvParsingException("Excel sheet exceeds maximum supported column limit of " + MAX_COLUMNS);
            }

            List<String> rawHeaders = new ArrayList<>(colCount);
            for (int c = 0; c < colCount; c++) {
                String val = readExcelCellAsString(headerRow.getCell(c), evaluator, formatter);
                if (val == null || val.isBlank()) {
                    throw new CsvParsingException("Column header at position " + (c + 1) + " cannot be blank");
                }
                rawHeaders.add(val.trim());
            }

            List<String> normalizedHeaders = validateAndNormalizeHeaders(rawHeaders);
            List<List<String>> rawRows = new ArrayList<>();

            while (rowIterator.hasNext()) {
                Row row = rowIterator.next();
                if (isExcelRowBlank(row)) {
                    continue;
                }
                if (rawRows.size() >= MAX_ROWS) {
                    throw new CsvParsingException("Excel sheet exceeds maximum row limit of " + MAX_ROWS);
                }
                List<String> values = new ArrayList<>(colCount);
                for (int c = 0; c < colCount; c++) {
                    values.add(readExcelCellAsString(row.getCell(c), evaluator, formatter));
                }
                rawRows.add(values);
            }

            if (rawRows.isEmpty()) {
                throw new CsvParsingException("Excel worksheet contains headers but no data rows");
            }

            List<ParsedColumn> columns = inferColumns(rawHeaders, normalizedHeaders, rawRows);
            List<List<ParsedCell>> typedRows = convertRows(columns, rawRows);
            return new ParsedCsvResult(safeName, columns, typedRows);
        } catch (CsvParsingException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new CsvParsingException("Failed to parse Excel (.xlsx) file: " + ex.getMessage());
        }
    }

    private boolean isExcelRowBlank(Row row) {
        if (row == null || row.getLastCellNum() <= 0) {
            return true;
        }
        for (int c = row.getFirstCellNum(); c < row.getLastCellNum(); c++) {
            Cell cell = row.getCell(c);
            if (cell != null && cell.getCellType() != CellType.BLANK) {
                if (cell.getCellType() == CellType.STRING && cell.getStringCellValue().isBlank()) {
                    continue;
                }
                return false;
            }
        }
        return true;
    }

    private String readExcelCellAsString(Cell cell, FormulaEvaluator evaluator, DataFormatter formatter) {
        if (cell == null) {
            return null;
        }
        CellType effectiveType = cell.getCellType();
        if (effectiveType == CellType.FORMULA) {
            effectiveType = evaluator.evaluateFormulaCell(cell);
        }

        return switch (effectiveType) {
            case BLANK -> null;
            case BOOLEAN -> String.valueOf(cell.getBooleanCellValue());
            case NUMERIC -> {
                if (DateUtil.isCellDateFormatted(cell)) {
                    LocalDate date = cell.getLocalDateTimeCellValue().toLocalDate();
                    yield date.toString();
                }
                BigDecimal bd = BigDecimal.valueOf(cell.getNumericCellValue());
                // Preserve exact decimals while stripping trailing floating noise like .0
                bd = bd.setScale(6, RoundingMode.HALF_UP).stripTrailingZeros();
                yield bd.scale() < 0 ? bd.setScale(0, RoundingMode.UNNECESSARY).toPlainString() : bd.toPlainString();
            }
            case STRING -> {
                String s = cell.getStringCellValue();
                yield (s == null || s.isBlank()) ? null : s.trim();
            }
            case ERROR -> null;
            default -> {
                String formatted = formatter.formatCellValue(cell, evaluator);
                yield (formatted == null || formatted.isBlank()) ? null : formatted.trim();
            }
        };
    }

    private String extractSafeSupportedFileName(String originalFilename) {
        if (originalFilename == null || originalFilename.isBlank()) {
            throw new CsvParsingException("Filename is required");
        }
        String fileName = Path.of(originalFilename).getFileName().toString().trim();
        String lower = fileName.toLowerCase(Locale.ROOT);
        if (!lower.endsWith(".csv") && !lower.endsWith(".xlsx")) {
            throw new CsvParsingException("Only .csv and .xlsx files are supported");
        }
        return fileName;
    }

    private List<String> validateAndNormalizeHeaders(List<String> rawHeaders) {
        List<String> normalized = new ArrayList<>(rawHeaders.size());
        Set<String> seen = new HashSet<>();

        for (int i = 0; i < rawHeaders.size(); i++) {
            String header = rawHeaders.get(i);
            if (header == null || header.isBlank()) {
                throw new CsvParsingException("Column header at position " + (i + 1) + " cannot be blank");
            }
            String norm = normalizeHeaderName(header);
            if (norm.isEmpty()) {
                throw new CsvParsingException("Column header '" + header + "' has no valid alphanumeric characters");
            }
            if (!seen.add(norm)) {
                throw new CsvParsingException("Duplicate column header detected after normalization: '" + header + "'");
            }
            normalized.add(norm);
        }
        return normalized;
    }

    private String normalizeHeaderName(String raw) {
        return raw.trim()
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "_")
                .replaceAll("^_+|_+$", "");
    }

    private List<ParsedColumn> inferColumns(
            List<String> rawHeaders,
            List<String> normalizedHeaders,
            List<List<String>> rawRows) {

        List<ParsedColumn> columns = new ArrayList<>(rawHeaders.size());

        for (int colIdx = 0; colIdx < rawHeaders.size(); colIdx++) {
            boolean nullable = false;
            int nonNullCount = 0;
            int numericCount = 0;
            int placeholderCount = 0;
            int dateCount = 0;
            int booleanCount = 0;
            int maxLen = 0;
            Set<String> distinctValues = new HashSet<>();

            for (List<String> row : rawRows) {
                String value = row.get(colIdx);
                if (value == null) {
                    nullable = true;
                    continue;
                }
                nonNullCount++;
                maxLen = Math.max(maxLen, value.length());
                if (distinctValues.size() <= Math.max(50, rawRows.size() / 2) + 1) {
                    distinctValues.add(value);
                }

                if (tryParseBigDecimal(value) != null) {
                    numericCount++;
                } else if (NULL_PLACEHOLDERS.contains(value.trim().toLowerCase(Locale.ROOT))) {
                    placeholderCount++;
                }
                if (tryParseDate(value) != null) {
                    dateCount++;
                }
                if (tryParseBoolean(value) != null) {
                    booleanCount++;
                }
            }

            ColumnDataType dataType;
            boolean isNumeric = false;
            boolean isCategorical = false;
            boolean isDate = false;

            boolean mostlyNumericWithPlaceholders = numericCount > 0
                    && (numericCount + placeholderCount) == nonNullCount
                    && ((double) numericCount / nonNullCount) >= 0.90;

            if (nonNullCount == 0) {
                dataType = ColumnDataType.TEXT;
                nullable = true;
            } else if (numericCount == nonNullCount || mostlyNumericWithPlaceholders) {
                dataType = ColumnDataType.NUMERIC;
                isNumeric = true;
                if (placeholderCount > 0) {
                    nullable = true;
                }
            } else if (dateCount == nonNullCount) {
                dataType = ColumnDataType.DATE;
                isDate = true;
                isCategorical = true;
            } else if (booleanCount == nonNullCount) {
                dataType = ColumnDataType.BOOLEAN;
                isCategorical = true;
            } else if (distinctValues.size() <= Math.max(50, rawRows.size() / 2) || maxLen <= 64) {
                dataType = ColumnDataType.CATEGORICAL;
                isCategorical = true;
            } else {
                dataType = ColumnDataType.TEXT;
            }

            columns.add(new ParsedColumn(
                    rawHeaders.get(colIdx).trim(),
                    normalizedHeaders.get(colIdx),
                    colIdx,
                    dataType,
                    nullable,
                    isNumeric,
                    isCategorical,
                    isDate
            ));
        }

        return columns;
    }

    private List<List<ParsedCell>> convertRows(List<ParsedColumn> columns, List<List<String>> rawRows) {
        List<List<ParsedCell>> typedRows = new ArrayList<>(rawRows.size());
        for (List<String> rawRow : rawRows) {
            List<ParsedCell> cells = new ArrayList<>(columns.size());
            for (int colIdx = 0; colIdx < columns.size(); colIdx++) {
                String raw = rawRow.get(colIdx);
                if (raw == null) {
                    cells.add(new ParsedCell(null, null, null, null));
                    continue;
                }
                String safeText = raw.length() > 1000 ? raw.substring(0, 1000) : raw;
                ParsedColumn col = columns.get(colIdx);
                switch (col.dataType()) {
                    case NUMERIC -> {
                        BigDecimal num = tryParseBigDecimal(raw);
                        if (num == null && NULL_PLACEHOLDERS.contains(raw.trim().toLowerCase(Locale.ROOT))) {
                            cells.add(new ParsedCell(null, null, null, null));
                        } else {
                            cells.add(new ParsedCell(num != null ? num.toPlainString() : safeText, num, null, null));
                        }
                    }
                    case DATE -> {
                        LocalDate d = tryParseDate(raw);
                        cells.add(new ParsedCell(d != null ? d.toString() : safeText, null, d, null));
                    }
                    case BOOLEAN -> cells.add(new ParsedCell(safeText.toLowerCase(Locale.ROOT), null, null, tryParseBoolean(raw)));
                    default -> cells.add(new ParsedCell(safeText, null, null, null));
                }
            }
            typedRows.add(cells);
        }
        return typedRows;
    }

    public static BigDecimal tryParseBigDecimal(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String cleaned = raw.trim();
        // Strip leading currency symbol (e.g. $1,250.50, €500, ₹1,200) or trailing %
        cleaned = cleaned.replaceAll("^[$€£₹]\\s*", "");
        cleaned = cleaned.replaceAll("\\s*%$", "");
        // Strip thousands separators only when matching standard grouping like 1,234.56
        if (cleaned.matches("^-?\\d{1,3}(,\\d{3})+(\\.\\d+)?$")) {
            cleaned = cleaned.replace(",", "");
        }
        try {
            return new BigDecimal(cleaned);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    public static LocalDate tryParseDate(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String cleaned = raw.trim();
        for (DateTimeFormatter formatter : DATE_FORMATTERS) {
            try {
                return LocalDate.parse(cleaned, formatter);
            } catch (DateTimeParseException ignored) {
            }
        }
        try {
            return LocalDateTime.parse(cleaned, DateTimeFormatter.ISO_LOCAL_DATE_TIME).toLocalDate();
        } catch (DateTimeParseException ignored) {
            return null;
        }
    }

    private Boolean tryParseBoolean(String raw) {
        if ("true".equalsIgnoreCase(raw)) {
            return Boolean.TRUE;
        }
        if ("false".equalsIgnoreCase(raw)) {
            return Boolean.FALSE;
        }
        return null;
    }
}
