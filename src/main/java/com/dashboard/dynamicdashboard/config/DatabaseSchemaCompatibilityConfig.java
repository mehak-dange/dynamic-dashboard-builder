package com.dashboard.dynamicdashboard.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import javax.sql.DataSource;
import java.sql.Connection;
import java.util.List;

/**
 * Ensures PostgreSQL enum CHECK constraints created by earlier Hibernate ddl-auto runs
 * remain compatible when new enum constants (e.g., DONUT, HORIZONTAL_BAR, AREA,
 * COUNT_DISTINCT, IN) are introduced, without modifying or deleting existing user data.
 */
@Component
public class DatabaseSchemaCompatibilityConfig implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DatabaseSchemaCompatibilityConfig.class);

    private final DataSource dataSource;
    private final JdbcTemplate jdbcTemplate;

    public DatabaseSchemaCompatibilityConfig(DataSource dataSource, JdbcTemplate jdbcTemplate) {
        this.dataSource = dataSource;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        try (Connection conn = dataSource.getConnection()) {
            String product = conn.getMetaData().getDatabaseProductName();
            if (product == null || !product.toLowerCase().contains("postgresql")) {
                return;
            }
        } catch (Exception ex) {
            log.warn("Could not inspect database metadata for constraint sync: {}", ex.getMessage());
            return;
        }

        syncColumnAndCheckConstraints("widget_configs", "widget_type", 30,
                List.of("KPI", "BAR", "HORIZONTAL_BAR", "LINE", "AREA", "PIE", "DONUT", "TABLE"));
        syncColumnAndCheckConstraints("metric_definitions", "aggregation_type", 25,
                List.of("SUM", "COUNT", "COUNT_DISTINCT", "AVG", "MIN", "MAX"));
        syncColumnAndCheckConstraints("audit_logs", "action", 40,
                List.of(
                        "WORKSPACE_CREATED", "WORKSPACE_UPDATED",
                        "MEMBER_ADDED", "MEMBER_ROLE_UPDATED", "MEMBER_REMOVED",
                        "DATASET_UPLOADED", "DATASET_DELETED",
                        "METRIC_CREATED", "METRIC_UPDATED", "METRIC_DELETED",
                        "DASHBOARD_CREATED", "DASHBOARD_UPDATED", "DASHBOARD_DUPLICATED",
                        "DASHBOARD_DELETED", "DASHBOARD_EXPORTED",
                        "WIDGET_CREATED", "WIDGET_UPDATED", "WIDGET_DELETED"
                ));
    }

    private void syncColumnAndCheckConstraints(
            String tableName,
            String columnName,
            int varcharLength,
            List<String> allowedValues) {
        try {
            jdbcTemplate.execute(
                    "ALTER TABLE " + tableName + " ALTER COLUMN " + columnName + " TYPE VARCHAR(" + varcharLength + ")"
            );

            List<String> existingChecks = jdbcTemplate.queryForList("""
                    SELECT con.conname
                    FROM pg_constraint con
                    JOIN pg_class rel ON rel.oid = con.conrelid
                    JOIN pg_attribute att ON att.attrelid = rel.oid AND att.attnum = ANY(con.conkey)
                    WHERE rel.relname = ?
                      AND con.contype = 'c'
                      AND att.attname = ?
                    """, String.class, tableName, columnName);

            for (String constraintName : existingChecks) {
                jdbcTemplate.execute("ALTER TABLE " + tableName + " DROP CONSTRAINT IF EXISTS \"" + constraintName + "\"");
            }

            String quotedValues = allowedValues.stream()
                    .map(v -> "'" + v + "'")
                    .collect(java.util.stream.Collectors.joining(", "));
            String newConstraintName = "chk_" + tableName + "_" + columnName;
            jdbcTemplate.execute(
                    "ALTER TABLE " + tableName + " ADD CONSTRAINT " + newConstraintName
                            + " CHECK (" + columnName + " IN (" + quotedValues + "))"
            );
        } catch (Exception ex) {
            log.warn("Skipped constraint sync for {}.{}: {}", tableName, columnName, ex.getMessage());
        }
    }
}
