package com.shuaxinzhixing.baobao;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** 把下载好的新安装包交给系统安装器。只有这一个文件，不对外公开，用到时临时授权。 */
public class FileShare extends ContentProvider {
    static final Uri APK = Uri.parse("content://com.shuaxinzhixing.baobao.files/update.apk");

    static File apk(Context c) {
        return new File(c.getCacheDir(), "update.apk");
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
        if (!APK.equals(u)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(apk(getContext()), ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri u) {
        return "application/vnd.android.package-archive";
    }

    @Override
    public Cursor query(Uri u, String[] cols, String where, String[] args, String order) {
        String[] want = cols == null ? new String[] {OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE} : cols;
        Object[] row = new Object[want.length];
        for (int k = 0; k < want.length; k++) row[k] = OpenableColumns.DISPLAY_NAME.equals(want[k]) ? "baobaoji.apk" : OpenableColumns.SIZE.equals(want[k]) ? (Object) apk(getContext()).length() : null;
        MatrixCursor c = new MatrixCursor(want, 1);
        c.addRow(row);
        return c;
    }

    @Override
    public Uri insert(Uri u, ContentValues v) {
        return null;
    }

    @Override
    public int update(Uri u, ContentValues v, String where, String[] args) {
        return 0;
    }

    @Override
    public int delete(Uri u, String where, String[] args) {
        return 0;
    }
}
