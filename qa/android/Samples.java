package local.viewerqa;
import android.content.*;
import android.database.*;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

// An isolated provider for the public fixtures packaged in the test APK.
public class Samples extends ContentProvider {
    public boolean onCreate(){return true;}
    public String getType(Uri uri){return "application/octet-stream";}
    File file(Uri uri) throws IOException {
        String name=uri.getLastPathSegment();
        if(name==null||!name.matches("(check|extraAVC|extraMPEG2)\\.[a-z0-9]+"))throw new FileNotFoundException();
        File out=new File(getContext().getCacheDir(),name);
        if(!out.exists()){
            try(InputStream in=getContext().getAssets().open(name);OutputStream s=new FileOutputStream(out)){
                byte[] buf=new byte[8192];int n;
                while((n=in.read(buf))>0)s.write(buf,0,n);
            }
        }
        return out;
    }
    public Cursor query(Uri uri,String[] cols,String selection,String[] args,String order){
        try{
            File f=file(uri);
            MatrixCursor c=new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE});
            c.addRow(new Object[]{f.getName(),f.length()});
            return c;
        }catch(IOException e){return null;}
    }
    public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
        try{return ParcelFileDescriptor.open(file(uri),ParcelFileDescriptor.MODE_READ_ONLY);}
        catch(IOException e){throw new FileNotFoundException();}
    }
    public Uri insert(Uri u,ContentValues c){throw new UnsupportedOperationException();}
    public int delete(Uri u,String w,String[] a){throw new UnsupportedOperationException();}
    public int update(Uri u,ContentValues c,String w,String[] a){throw new UnsupportedOperationException();}
}
