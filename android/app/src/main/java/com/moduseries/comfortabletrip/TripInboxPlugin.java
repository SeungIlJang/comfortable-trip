package com.moduseries.comfortabletrip;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

/**
 * 다른 앱에서 "열기"나 "공유"로 보낸 여행 파일·글을 받아 둔다.
 * 앱(JS)이 take()로 가져가면 비운다. 받은 내용은 글자로만 넘기고 여기서 해석하지 않는다.
 * 파일은 기기 안에서 읽기만 하고 어디로도 보내지 않는다.
 */
@CapacitorPlugin(name = "TripInbox")
public class TripInboxPlugin extends Plugin {
    // 가져오기 화면과 같은 한도(src/import/index.js의 MAX_FILE_BYTES)
    private static final int MAX_BYTES = 5 * 1024 * 1024;

    private Intent pending;

    @Override
    public void load() {
        // 앱이 꺼져 있을 때 열기·공유로 시작했으면 그 인텐트를 받아 둔다
        keep(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (keep(intent)) notifyListeners("received", new JSObject(), true);
    }

    private boolean keep(Intent intent) {
        if (intent == null) return false;
        String action = intent.getAction();
        if (!Intent.ACTION_VIEW.equals(action) && !Intent.ACTION_SEND.equals(action)) return false;
        // 초대 링크(com.moduseries.comfortabletrip://join)는 파일이 아니다. App 플러그인이 받게 그대로 둔다
        if (Intent.ACTION_VIEW.equals(action) && (intent.getData() == null || !"content".equals(intent.getData().getScheme()))) return false;
        pending = intent;
        // 같은 인텐트를 두 번 가져오지 않게 액티비티의 인텐트를 평범한 시작으로 바꿔 둔다
        getActivity().setIntent(new Intent(Intent.ACTION_MAIN));
        return true;
    }

    @PluginMethod
    public void take(PluginCall call) {
        Intent intent = pending;
        pending = null;
        JSObject result = new JSObject();
        if (intent == null) {
            call.resolve(result);
            return;
        }
        try {
            Uri uri = Intent.ACTION_VIEW.equals(intent.getAction()) ? intent.getData() : streamOf(intent);
            if (uri != null) {
                result.put("name", nameOf(uri));
                byte[] bytes = readLimited(uri);
                if (bytes == null) {
                    result.put("error", "too-large");
                } else {
                    result.put("text", new String(bytes, StandardCharsets.UTF_8));
                }
            } else {
                CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
                if (text == null) {
                    result.put("error", "empty");
                } else if (text.length() > MAX_BYTES) {
                    result.put("error", "too-large");
                } else {
                    result.put("text", text.toString());
                }
            }
        } catch (Exception e) {
            result.put("error", "unreadable");
        }
        call.resolve(result);
    }

    @SuppressWarnings("deprecation")
    private Uri streamOf(Intent intent) {
        Object stream = intent.getParcelableExtra(Intent.EXTRA_STREAM);
        return stream instanceof Uri ? (Uri) stream : null;
    }

    private String nameOf(Uri uri) {
        if (!"content".equals(uri.getScheme())) return uri.getLastPathSegment();
        try (Cursor cursor = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) return cursor.getString(0);
        } catch (Exception ignored) {
            // 이름을 몰라도 내용은 읽을 수 있다
        }
        return null;
    }

    // 한도를 넘으면 null
    private byte[] readLimited(Uri uri) throws Exception {
        try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IllegalStateException("no stream");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16 * 1024];
            int total = 0;
            int read;
            while ((read = in.read(buffer)) != -1) {
                total += read;
                if (total > MAX_BYTES) return null;
                out.write(buffer, 0, read);
            }
            return out.toByteArray();
        }
    }
}
