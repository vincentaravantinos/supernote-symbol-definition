package com.symbol_definition;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

public class SDFileStorageModule extends ReactContextBaseJavaModule {
    private static final String FILE_NAME = "symbol-table.json";
    private final ReactApplicationContext reactContext;

    SDFileStorageModule(ReactApplicationContext context) {
        super(context);
        reactContext = context;
    }

    @Override
    public String getName() {
        return "SDFileStorage";
    }

    @ReactMethod
    public void readFile(Promise promise) {
        try {
            File file = new File(reactContext.getFilesDir(), FILE_NAME);
            if (!file.exists()) {
                promise.resolve(null);
                return;
            }
            byte[] bytes = new byte[(int) file.length()];
            FileInputStream input = new FileInputStream(file);
            try {
                int read = input.read(bytes);
                promise.resolve(read < 0 ? "" : new String(bytes, 0, read, StandardCharsets.UTF_8));
            } finally {
                input.close();
            }
        } catch (Exception e) {
            promise.reject("SD_READ_FAILED", e);
        }
    }

    @ReactMethod
    public void cleanupOldVersions(String pluginDir, Promise promise) {
        try {
            File dir = new File(pluginDir);
            File[] files = dir.listFiles();
            if (files == null || files.length == 0) {
                promise.resolve(result(0, ""));
                return;
            }
            long maxTs = -1;
            for (File f : files) {
                String name = f.getName();
                if (name.startsWith("app_") && name.endsWith(".npk")) {
                    long ts = leadingDigits(name.substring(4));
                    if (ts > maxTs) maxTs = ts;
                }
            }
            if (maxTs < 0) {
                promise.resolve(result(0, ""));
                return;
            }
            String keep = Long.toString(maxTs);
            long freed = 0;
            for (File f : files) {
                String name = f.getName();
                if (name.startsWith("app_") && !name.contains(keep))
                    freed += deleteRecursively(f);
            }
            File oat = new File(dir, "oat");
            if (oat.isDirectory()) {
                for (File arch : safeList(oat)) {
                    if (!arch.isDirectory()) continue;
                    for (File f : safeList(arch)) {
                        if (f.getName().startsWith("app_") && !f.getName().contains(keep))
                            freed += deleteRecursively(f);
                    }
                }
            }
            promise.resolve(result(freed, keep));
        } catch (Exception e) {
            promise.reject("SD_CLEANUP_FAILED", e);
        }
    }

    private static WritableMap result(long freed, String kept) {
        WritableMap m = Arguments.createMap();
        m.putDouble("freed", (double) freed);
        m.putString("kept", kept);
        return m;
    }

    private static long leadingDigits(String s) {
        int i = 0;
        while (i < s.length() && Character.isDigit(s.charAt(i))) i++;
        if (i == 0) return -1;
        try { return Long.parseLong(s.substring(0, i)); } catch (NumberFormatException e) { return -1; }
    }

    private static File[] safeList(File dir) {
        File[] list = dir.listFiles();
        return list != null ? list : new File[0];
    }

    private static long deleteRecursively(File f) {
        long size = 0;
        if (f.isDirectory()) {
            for (File child : safeList(f)) size += deleteRecursively(child);
        } else {
            size = f.length();
        }
        f.delete();
        return size;
    }

    @ReactMethod
    public void writeFile(String json, Promise promise) {
        try {
            File file = new File(reactContext.getFilesDir(), FILE_NAME);
            FileOutputStream output = new FileOutputStream(file, false);
            try {
                output.write(json.getBytes(StandardCharsets.UTF_8));
                output.flush();
            } finally {
                output.close();
            }
            promise.resolve(true);
        } catch (Exception e) {
            promise.reject("SD_WRITE_FAILED", e);
        }
    }
}
