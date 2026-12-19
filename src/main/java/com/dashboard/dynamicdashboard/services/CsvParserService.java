package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.enums.ColumnDataType;
import com.dashboard.dynamicdashboard.exceptions.CsvParsingException;
import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.math.BigDecimal;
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
            throw new CsvParsingException("Uploaded CSV file is empty");
        }
        if (file.getSize() > MAX_FILE_BYTES) {
            throw new CsvParsingException("CSV file exceeds maximum size of 10 MB");
        }

        String safeName = extractSafeCsvFileName(file.getOriginalFilename());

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

    private String extractSafeCsvFileName(String originalFilename) {
        if (originalFilename == null || originalFilename.isBlank()) {
            throw new CsvParsingException("Filename is required");
        }
        String fileName = Path.of(originalFilename).getFileName().toString().trim();
        if (!fileName.toLowerCase(Locale.ROOT).endsWith(".csv")) {
            throw new CsvParsingException("Only .csv files are supported");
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

            if (nonNullCount == 0) {
                dataType = ColumnDataType.TEXT;
                nullable = true;
            } else if (numericCount == nonNullCount) {
                dataType = ColumnDataType.NUMERIC;
                isNumeric = true;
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
                    case NUMERIC -> cells.add(new ParsedCell(safeText, tryParseBigDecimal(raw), null, null));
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
        // Strip thousands separators only when strictly matching standard grouping like 1,234.56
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
