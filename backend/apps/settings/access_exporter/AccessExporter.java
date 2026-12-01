package com.servermanagement.backup;

import com.fasterxml.jackson.core.JsonFactory;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.healthmarketscience.jackcess.ColumnBuilder;
import com.healthmarketscience.jackcess.DataType;
import com.healthmarketscience.jackcess.Database;
import com.healthmarketscience.jackcess.DatabaseBuilder;
import com.healthmarketscience.jackcess.Table;
import com.healthmarketscience.jackcess.TableBuilder;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

public final class AccessExporter {
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String PRIMARY_KEY_COLUMN = "django_pk";
    private static final int MAX_COLUMNS = 255;
    private static final int MAX_IDENTIFIER_LENGTH = 64;

    private AccessExporter() {
    }

    public static void main(String[] args) throws Exception {
        if (args.length != 2) {
            throw new IllegalArgumentException("Expected input JSON and output ACCDB paths.");
        }

        Path input = Path.of(args[0]);
        Path output = Path.of(args[1]);
        if (!Files.isRegularFile(input)) {
            throw new IllegalArgumentException("The Django JSON export does not exist.");
        }

        Map<String, ModelSchema> schemas = collectSchemas(input);
        Files.deleteIfExists(output);
        try (Database database = new DatabaseBuilder(output.toFile())
                .setFileFormat(Database.FileFormat.V2010)
                .create()) {
            Map<String, Table> tables = createTables(database, schemas);
            writeRecords(input, schemas, tables);
        }
    }

    private static Map<String, ModelSchema> collectSchemas(Path input) throws IOException {
        Map<String, ModelSchema> schemas = new LinkedHashMap<>();
        Set<String> tableNames = new HashSet<>();
        forEachRecord(input, record -> {
            String modelName = requiredText(record, "model");
            JsonNode fields = record.path("fields");
            if (!fields.isObject()) {
                throw new IllegalArgumentException("A Django record has no fields object.");
            }

            ModelSchema schema = schemas.computeIfAbsent(
                    modelName,
                    name -> new ModelSchema(
                            name,
                            uniqueIdentifier(
                                    "T_" + name.replace('.', '_'),
                                    MAX_IDENTIFIER_LENGTH,
                                    tableNames
                            )
                    )
            );
            fields.fields().forEachRemaining(entry -> schema.addField(
                    entry.getKey(), typeOf(entry.getValue())
            ));
        });

        for (ModelSchema schema : schemas.values()) {
            if (schema.fields.size() + 1 > MAX_COLUMNS) {
                throw new IllegalArgumentException(
                        "Model " + schema.modelName + " has more than " + (MAX_COLUMNS - 1)
                                + " fields and cannot fit in an Access table."
                );
            }
        }
        return schemas;
    }

    private static Map<String, Table> createTables(
            Database database, Map<String, ModelSchema> schemas
    ) throws IOException {
        Map<String, Table> tables = new LinkedHashMap<>();
        for (ModelSchema schema : schemas.values()) {
            TableBuilder builder = new TableBuilder(schema.tableName);
            builder.addColumn(new ColumnBuilder(PRIMARY_KEY_COLUMN, DataType.MEMO));
            for (FieldSchema field : schema.fields.values()) {
                builder.addColumn(new ColumnBuilder(
                        field.accessName,
                        field.type == null ? DataType.MEMO : field.type
                ));
            }
            tables.put(schema.modelName, builder.toTable(database));
        }
        return tables;
    }

    private static void writeRecords(
            Path input, Map<String, ModelSchema> schemas, Map<String, Table> tables
    ) throws IOException {
        forEachRecord(input, record -> {
            String modelName = requiredText(record, "model");
            ModelSchema schema = schemas.get(modelName);
            if (schema == null) {
                throw new IllegalArgumentException("The Django model schema is missing.");
            }

            JsonNode fields = record.path("fields");
            Object[] values = new Object[schema.fields.size() + 1];
            values[0] = textValue(record.get("pk"));
            int index = 1;
            for (FieldSchema field : schema.fields.values()) {
                values[index++] = accessValue(
                        fields.get(field.originalName),
                        field.type == null ? DataType.MEMO : field.type
                );
            }
            tables.get(modelName).addRow(values);
        });
    }

    private static void forEachRecord(Path input, RecordConsumer consumer) throws IOException {
        JsonFactory factory = MAPPER.getFactory();
        try (JsonParser parser = factory.createParser(input.toFile())) {
            if (parser.nextToken() != JsonToken.START_ARRAY) {
                throw new IllegalArgumentException("The Django JSON export must be an array.");
            }
            while (parser.nextToken() != JsonToken.END_ARRAY) {
                if (parser.currentToken() != JsonToken.START_OBJECT) {
                    throw new IllegalArgumentException("The Django JSON export contains an invalid record.");
                }
                consumer.accept(MAPPER.readTree(parser));
            }
        }
    }

    private static String requiredText(JsonNode record, String field) {
        JsonNode value = record.get(field);
        if (value == null || !value.isTextual() || value.asText().isBlank()) {
            throw new IllegalArgumentException("A Django record has an invalid " + field + " value.");
        }
        return value.asText();
    }

    private static DataType typeOf(JsonNode value) {
        if (value == null || value.isNull()) {
            return null;
        }
        if (value.isTextual() || value.isContainerNode()) {
            return DataType.MEMO;
        }
        if (value.isBoolean()) {
            return DataType.BOOLEAN;
        }
        if (value.isIntegralNumber() && value.canConvertToInt()) {
            return DataType.LONG;
        }
        return DataType.MEMO;
    }

    private static Object accessValue(JsonNode value, DataType type) throws IOException {
        if (value == null || value.isNull()) {
            return null;
        }
        if (type == DataType.BOOLEAN && value.isBoolean()) {
            return value.booleanValue();
        }
        if (type == DataType.LONG && value.isIntegralNumber() && value.canConvertToInt()) {
            return value.intValue();
        }
        return textValue(value);
    }

    private static String textValue(JsonNode value) throws IOException {
        if (value == null || value.isNull()) {
            return null;
        }
        if (value.isTextual()) {
            return value.textValue();
        }
        if (value.isValueNode()) {
            return value.asText();
        }
        return MAPPER.writeValueAsString(value);
    }

    private static String uniqueIdentifier(String source, int maxLength, Set<String> used) {
        String base = source.replaceAll("[^A-Za-z0-9_]", "_");
        if (base.isEmpty() || !Character.isLetter(base.charAt(0))) {
            base = "T_" + base;
        }
        if (base.length() > maxLength) {
            base = base.substring(0, maxLength - 9) + "_" + shortHash(base);
        }

        String candidate = base;
        int suffix = 2;
        while (!used.add(candidate.toLowerCase(Locale.ROOT))) {
            String ending = "_" + suffix++;
            candidate = base.substring(0, Math.min(base.length(), maxLength - ending.length())) + ending;
        }
        return candidate;
    }

    private static String shortHash(String value) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(value.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            StringBuilder result = new StringBuilder(8);
            for (int i = 0; i < 4; i++) {
                result.append(String.format(Locale.ROOT, "%02x", digest[i]));
            }
            return result.toString();
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 is unavailable.", exception);
        }
    }

    private static final class ModelSchema {
        private final String modelName;
        private final String tableName;
        private final Map<String, FieldSchema> fields = new LinkedHashMap<>();
        private final Set<String> usedFieldNames = new HashSet<>();

        private ModelSchema(String modelName, String tableName) {
            this.modelName = modelName;
            this.tableName = tableName;
            usedFieldNames.add(PRIMARY_KEY_COLUMN.toLowerCase(Locale.ROOT));
        }

        private void addField(String name, DataType type) {
            FieldSchema existing = fields.get(name);
            if (existing == null) {
                fields.put(name, new FieldSchema(
                        name,
                        uniqueIdentifier(name, MAX_IDENTIFIER_LENGTH, usedFieldNames),
                        type
                ));
            } else if (type != null && existing.type == null) {
                fields.put(name, new FieldSchema(name, existing.accessName, type));
            } else if (type != null && existing.type != type && existing.type != DataType.MEMO) {
                fields.put(name, new FieldSchema(name, existing.accessName, DataType.MEMO));
            }
        }
    }

    private record FieldSchema(String originalName, String accessName, DataType type) {
    }

    @FunctionalInterface
    private interface RecordConsumer {
        void accept(JsonNode record) throws IOException;
    }
}
