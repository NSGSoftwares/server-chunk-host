package com.servermanagement.backup;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.healthmarketscience.jackcess.Column;
import com.healthmarketscience.jackcess.Database;
import com.healthmarketscience.jackcess.DatabaseBuilder;
import com.healthmarketscience.jackcess.DataType;
import com.healthmarketscience.jackcess.Row;
import com.healthmarketscience.jackcess.Table;
import com.healthmarketscience.jackcess.TableBuilder;
import com.healthmarketscience.jackcess.ColumnBuilder;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Read Access tables for mapped user imports and generate a user import template. */
public final class AccessUserFile {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final List<String> TEMPLATE_FIELDS = List.of(
            "subscription_type", "username", "email", "first_name", "last_name",
            "phone_country_code", "phone_number", "windows_username", "target_server",
            "vm_name", "description", "server_name", "rental_name", "max_connections",
            "start_date", "end_date", "subscription_amount", "cpu_cores",
            "ram_limit_gb", "storage_quota_gb", "assigned_drive", "status"
    );

    private AccessUserFile() { }

    public static void main(String[] args) throws Exception {
        if (args.length < 2) throw new IllegalArgumentException("Expected command and paths.");
        switch (args[0]) {
            case "inspect" -> inspect(Path.of(args[1]), Path.of(args[2]));
            case "extract" -> extract(Path.of(args[1]), args[2], Path.of(args[3]));
            case "template" -> template(Path.of(args[1]));
            default -> throw new IllegalArgumentException("Unsupported Access user file command.");
        }
    }

    private static void inspect(Path input, Path output) throws IOException {
        Map<String, Object> result = new LinkedHashMap<>();
        List<Map<String, Object>> tables = new ArrayList<>();
        try (Database db = DatabaseBuilder.open(input.toFile())) {
            for (String tableName : db.getTableNames()) {
                Table table = db.getTable(tableName);
                List<String> columns = table.getColumns().stream().map(Column::getName).toList();
                Map<String, Object> entry = new LinkedHashMap<>();
                entry.put("name", tableName);
                entry.put("columns", columns);
                tables.add(entry);
            }
        }
        result.put("tables", tables);
        MAPPER.writeValue(output.toFile(), result);
    }

    private static void extract(Path input, String tableName, Path output) throws IOException {
        List<Map<String, Object>> rows = new ArrayList<>();
        try (Database db = DatabaseBuilder.open(input.toFile())) {
            Table table = db.getTable(tableName);
            if (table == null) throw new IllegalArgumentException("The selected table was not found.");
            List<String> columns = table.getColumns().stream().map(Column::getName).toList();
            for (Row row : table) {
                if (rows.size() >= 5000) throw new IllegalArgumentException("Imports are limited to 5,000 rows per file.");
                rows.add(rowMap(row, columns));
            }
        }
        MAPPER.writeValue(output.toFile(), rows);
    }

    private static Map<String, Object> rowMap(Row row, List<String> columns) {
        Map<String, Object> values = new LinkedHashMap<>();
        for (String column : columns) {
            Object value = row.get(column);
            if (value instanceof Date date) value = date.toInstant().toString();
            else if (value instanceof byte[] bytes) value = java.util.Base64.getEncoder().encodeToString(bytes);
            else if (value != null && !(value instanceof String || value instanceof Number || value instanceof Boolean)) value = value.toString();
            values.put(column, value);
        }
        return values;
    }

    private static void template(Path output) throws IOException {
        Files.deleteIfExists(output);
        try (Database db = new DatabaseBuilder(output.toFile()).setFileFormat(Database.FileFormat.V2010).create()) {
            TableBuilder builder = new TableBuilder("Users");
            for (String field : TEMPLATE_FIELDS) builder.addColumn(new ColumnBuilder(field, DataType.MEMO));
            Table table = builder.toTable(db);
            Object[] vm = new Object[TEMPLATE_FIELDS.size()];
            Object[] rental = new Object[TEMPLATE_FIELDS.size()];
            Map<String, Object> vmValues = new LinkedHashMap<>();
            vmValues.put("subscription_type", "VM"); vmValues.put("username", "existing_vm_user");
            LocalDate start = LocalDate.now();
            vmValues.put("email", "vm@example.com"); vmValues.put("first_name", "Existing");
            vmValues.put("last_name", "VM"); vmValues.put("target_server", "");
            vmValues.put("vm_name", "Existing VM"); vmValues.put("start_date", start.toString());
            vmValues.put("end_date", start.plusYears(1).toString()); vmValues.put("status", "ACTIVE");
            Map<String, Object> rentalValues = new LinkedHashMap<>(vmValues);
            rentalValues.put("subscription_type", "RENTAL"); rentalValues.put("username", "existing_rental_user");
            rentalValues.put("email", "rental@example.com"); rentalValues.put("vm_name", "");
            rentalValues.put("server_name", "Existing Server"); rentalValues.put("rental_name", "Existing Rental");
            for (int i = 0; i < TEMPLATE_FIELDS.size(); i++) {
                Object vmValue = vmValues.get(TEMPLATE_FIELDS.get(i));
                Object rentalValue = rentalValues.get(TEMPLATE_FIELDS.get(i));
                vm[i] = vmValue == null ? null : vmValue.toString();
                rental[i] = rentalValue == null ? null : rentalValue.toString();
            }
            table.addRow(vm);
            table.addRow(rental);
        }
    }
}
