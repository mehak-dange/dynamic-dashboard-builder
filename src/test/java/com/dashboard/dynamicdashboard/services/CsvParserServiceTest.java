package com.dashboard.dynamicdashboard.services;

import com.dashboard.dynamicdashboard.enums.ColumnDataType;
import com.dashboard.dynamicdashboard.exceptions.CsvParsingException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CsvParserServiceTest {

    private final CsvParserService parserService = new CsvParserService();

    @Test
    void parse_detectsColumnTypesWithBomAndNullableValues() {
        String csv = "\uFEFFOrder Date,Region,Revenue,Active\n"
                + "2026-01-10,North,1250.50,true\n"
                + "2026-01-11,South,,false\n"
                + "2026-01-12,North,750.00,true\n";

        MockMultipartFile file = new MockMultipartFile(
                "file",
                "sales.csv",
                "text/csv",
                csv.getBytes(StandardCharsets.UTF_8)
        );

        CsvParserService.ParsedCsvResult result = parserService.parse(file);

        assertThat(result.safeFileName()).isEqualTo("sales.csv");
        assertThat(result.rows()).hasSize(3);
        assertThat(result.columns()).hasSize(4);

        assertThat(result.columns().get(0).normalizedName()).isEqualTo("order_date");
        assertThat(result.columns().get(0).dataType()).isEqualTo(ColumnDataType.DATE);
        assertThat(result.columns().get(0).dateCompatible()).isTrue();

        assertThat(result.columns().get(1).normalizedName()).isEqualTo("region");
        assertThat(result.columns().get(1).dataType()).isEqualTo(ColumnDataType.CATEGORICAL);

        assertThat(result.columns().get(2).normalizedName()).isEqualTo("revenue");
        assertThat(result.columns().get(2).dataType()).isEqualTo(ColumnDataType.NUMERIC);
        assertThat(result.columns().get(2).nullable()).isTrue();

        assertThat(result.columns().get(3).normalizedName()).isEqualTo("active");
        assertThat(result.columns().get(3).dataType()).isEqualTo(ColumnDataType.BOOLEAN);
    }

    @Test
    void parse_rejectsNonCsvFileEmptyFileDuplicateHeadersAndMalformedRow() {
        MockMultipartFile txtFile = new MockMultipartFile("file", "notes.txt", "text/plain", "a,b\n1,2".getBytes());
        assertThatThrownBy(() -> parserService.parse(txtFile))
                .isInstanceOf(CsvParsingException.class)
                .hasMessageContaining(".csv");

        MockMultipartFile empty = new MockMultipartFile("file", "empty.csv", "text/csv", new byte[0]);
        assertThatThrownBy(() -> parserService.parse(empty))
                .isInstanceOf(CsvParsingException.class)
                .hasMessageContaining("empty");

        MockMultipartFile duplicateHeaders = new MockMultipartFile(
                "file", "dup.csv", "text/csv", "Total Sales,total_sales\n10,20\n".getBytes());
        assertThatThrownBy(() -> parserService.parse(duplicateHeaders))
                .isInstanceOf(CsvParsingException.class)
                .hasMessageContaining("Duplicate column header");

        MockMultipartFile malformedRow = new MockMultipartFile(
                "file", "bad.csv", "text/csv", "a,b\n1,2\n3\n".getBytes());
        assertThatThrownBy(() -> parserService.parse(malformedRow))
                .isInstanceOf(CsvParsingException.class)
                .hasMessageContaining("Malformed CSV row");
    }
}
