package com.dashboard.dynamicdashboard.repositories;

import com.dashboard.dynamicdashboard.entities.DatasetCell;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface DatasetCellRepository extends JpaRepository<DatasetCell, Long> {

    @Query("""
            SELECT c FROM DatasetCell c
            JOIN FETCH c.column
            WHERE c.row.id IN :rowIds
            """)
    List<DatasetCell> findAllByRowIdInWithColumn(@Param("rowIds") List<Long> rowIds);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("DELETE FROM DatasetCell c WHERE c.dataset.id = :datasetId")
    void deleteByDatasetId(@Param("datasetId") Long datasetId);

    @Query("""
            SELECT DISTINCT c.textValue FROM DatasetCell c
            WHERE c.column.id = :columnId AND c.textValue IS NOT NULL
            ORDER BY c.textValue ASC
            """)
    List<String> findDistinctTextValuesByColumnId(@Param("columnId") Long columnId);

    @Query("""
            SELECT c.column.id, COUNT(DISTINCT c.textValue)
            FROM DatasetCell c
            WHERE c.dataset.id = :datasetId AND c.textValue IS NOT NULL
            GROUP BY c.column.id
            """)
    List<Object[]> countDistinctValuesPerColumn(@Param("datasetId") Long datasetId);

    @Query("""
            SELECT MIN(c.numericValue), MAX(c.numericValue)
            FROM DatasetCell c
            WHERE c.column.id = :columnId AND c.numericValue IS NOT NULL
            """)
    List<Object[]> findNumericBoundsByColumnId(@Param("columnId") Long columnId);

    @Query("""
            SELECT MIN(c.dateValue), MAX(c.dateValue)
            FROM DatasetCell c
            WHERE c.column.id = :columnId AND c.dateValue IS NOT NULL
            """)
    List<Object[]> findDateBoundsByColumnId(@Param("columnId") Long columnId);

    @Query("""
            SELECT DISTINCT c.textValue FROM DatasetCell c
            WHERE c.column.id = :columnId AND c.row.id IN :rowIds AND c.textValue IS NOT NULL
            ORDER BY c.textValue ASC
            """)
    List<String> findDistinctTextValuesByColumnIdAndRowIds(
            @Param("columnId") Long columnId,
            @Param("rowIds") List<Long> rowIds
    );

    @Query("""
            SELECT MIN(c.numericValue), MAX(c.numericValue)
            FROM DatasetCell c
            WHERE c.column.id = :columnId AND c.row.id IN :rowIds AND c.numericValue IS NOT NULL
            """)
    List<Object[]> findNumericBoundsByColumnIdAndRowIds(
            @Param("columnId") Long columnId,
            @Param("rowIds") List<Long> rowIds
    );

    @Query("""
            SELECT MIN(c.dateValue), MAX(c.dateValue)
            FROM DatasetCell c
            WHERE c.column.id = :columnId AND c.row.id IN :rowIds AND c.dateValue IS NOT NULL
            """)
    List<Object[]> findDateBoundsByColumnIdAndRowIds(
            @Param("columnId") Long columnId,
            @Param("rowIds") List<Long> rowIds
    );
}
