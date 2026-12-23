package io.github.foamfish01.project99;

import android.content.*;
import android.graphics.*;
import android.media.ExifInterface;
import android.net.Uri;
import android.util.Base64;
import org.json.*;
import java.io.*;
import java.net.*;
import java.security.SecureRandom;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

final class Campus {
    final Context context;
    final SharedPreferences prefs;
    final String visitor;
    final JSONArray topics;
    private JSONObject archive;

    Campus(Context context) {
        this.context=context.getApplicationContext();
        prefs=context.getSharedPreferences("campus",0);
        String id=prefs.getString("visitor","");
        if(id.length()!=64) {
            byte[] bytes=new byte[32];
            new SecureRandom().nextBytes(bytes);
            StringBuilder hex=new StringBuilder();
            for(byte b:bytes) hex.append(String.format(Locale.US,"%02x",b&255));
            id=hex.toString();
            prefs.edit().putString("visitor",id).apply();
        }
        visitor=id;
        try { topics=new JSONArray(asset("topics.json")); }
        catch(Exception ex) { throw new IllegalStateException(ex); }
    }

    private String asset(String name) throws IOException {
        try(InputStream in=context.getAssets().open(name)) { return text(in); }
    }

    synchronized JSONArray archived(String key) throws Exception {
        if(archive==null) archive=new JSONObject(asset("archive.json"));
        JSONArray notes=archive.optJSONArray(key);
        return notes!=null?notes:new JSONArray();
    }

    static String room(int year,int number) {
        if(year<2026||year>2028||number<1||number>13) throw new IllegalArgumentException();
        return year==2026?"c"+number:"c"+year+(number<10?"0":"")+number;
    }

    static String topic(int i) { return i==18?"food":"t"+(i+1); }

    String title(String key) {
        if(key.equals("wall")) return "照片墙";
        if(key.equals("photos")) return "建模投稿";
        if(key.startsWith("c")) {
            boolean old=key.length()<4;
            return (old?"2026":key.substring(1,5))+" 届 "+Integer.parseInt(key.substring(old?1:5))+" 班";
        }
        return topics.optJSONArray(key.equals("food")?18:Integer.parseInt(key.substring(1))-1).optString(0);
    }

    static String text(InputStream in) throws IOException {
        if(in==null) throw new IOException();
        ByteArrayOutputStream buf=new ByteArrayOutputStream();
        byte[] block=new byte[16384];
        for(int read;(read=in.read(block))!=-1;) {
            if(buf.size()+read>12*1024*1024) throw new IOException();
            buf.write(block,0,read);
        }
        return buf.toString("UTF-8");
    }

    static final class Message extends IOException {
        Message(String s){ super(s); }
    }

    // A mutation gets a single attempt. Never re-submit on a timeout.
    Object call(String path,String method,JSONObject body) throws Exception {
        JSONObject packet=new JSONObject().put("path","/api/book?path="+path)
            .put("method",method).put("visitor",visitor).put("body",body);
        byte[] data=packet.toString().getBytes(StandardCharsets.UTF_8);
        if(data.length>=4180000) throw new Message("图片太大，请减少张数后再试。");
        HttpURLConnection c=(HttpURLConnection)new URL(AppSite.API).openConnection(Proxy.NO_PROXY);
        try {
            c.setConnectTimeout(9000);
            c.setReadTimeout(method.equals("GET")?15000:40000);
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setDoOutput(true);
            c.setRequestMethod("POST");
            c.setRequestProperty("Origin",AppSite.ORIGIN);
            c.setRequestProperty("Content-Type","text/plain;charset=UTF-8");
            c.setFixedLengthStreamingMode(data.length);
            try(OutputStream out=c.getOutputStream()) { out.write(data); }
            int code=c.getResponseCode();
            try(InputStream in=code<400?c.getInputStream():c.getErrorStream()) {
                Object result=new JSONTokener(text(in)).nextValue();
                if(result instanceof JSONObject) {
                    JSONObject json=(JSONObject)result;
                    if(json.has("error")||json.has("errCode")) throw new Message(json.optString("error","云端暂时无法连接。"));
                }
                if(code<200||code>=300) throw new IOException();
                return result;
            }
        } finally { c.disconnect(); }
    }

    Object get(String path) throws Exception { return call(path,"GET",null); }

    Bitmap photo(long id,boolean thumb) throws Exception {
        JSONObject data=(JSONObject)get("photo%2F"+id+(thumb?"&thumb=1":""));
        byte[] bytes=Base64.decode(data.getString("jpeg"),Base64.DEFAULT);
        Bitmap bmp=BitmapFactory.decodeByteArray(bytes,0,bytes.length);
        if(bmp==null) throw new IOException();
        return bmp;
    }

    private InputStream stream(Uri uri) throws IOException {
        if(!"content".equals(uri.getScheme())) throw new IOException();
        InputStream in=context.getContentResolver().openInputStream(uri);
        if(in==null) throw new IOException();
        return in;
    }

    Bitmap picture(Uri uri,int bound) throws IOException {
        BitmapFactory.Options opts=new BitmapFactory.Options();
        opts.inJustDecodeBounds=true;
        try(InputStream in=stream(uri)) { BitmapFactory.decodeStream(in,null,opts); }
        if(opts.outWidth<1||opts.outHeight<1) throw new Message("无法读取照片，请选择 JPG、PNG 或 WebP。");
        opts.inJustDecodeBounds=false;
        opts.inSampleSize=1;
        while(Math.max(opts.outWidth,opts.outHeight)/opts.inSampleSize>bound*1.4) opts.inSampleSize*=2;
        int orientation=1;
        try(InputStream in=stream(uri)){
            orientation=new ExifInterface(in).getAttributeInt(ExifInterface.TAG_ORIENTATION,1);
        } catch(IOException ignored) {}
        Bitmap src;
        try(InputStream in=stream(uri)){ src=BitmapFactory.decodeStream(in,null,opts); }
        if(src==null) throw new Message("请重新选择图片。");
        Matrix m=new Matrix();
        if(orientation==3||orientation==4) m.setRotate(180);
        if(orientation==5||orientation==6) m.setRotate(90);
        if(orientation==7||orientation==8) m.setRotate(-90);
        float k=Math.min(1f,(float)bound/Math.max(src.getWidth(),src.getHeight()));
        boolean mirror=orientation==2||orientation==4||orientation==5||orientation==7;
        m.postScale(mirror?-k:k,k);
        Bitmap out=Bitmap.createBitmap(src,0,0,src.getWidth(),src.getHeight(),m,true);
        if(out!=src) src.recycle();
        return out;
    }

    String jpeg(Uri uri,int count,boolean model) throws Exception {
        Bitmap bmp=picture(uri,model?2800:2000);
        try {
            ByteArrayOutputStream buf=new ByteArrayOutputStream();
            for(int attempt=0;attempt<6;attempt++) {
                buf.reset();
                if(!bmp.compress(Bitmap.CompressFormat.JPEG,90-attempt*6,buf)) throw new IOException();
                if(buf.size()<=2950000/count) return "data:image/jpeg;base64,"+Base64.encodeToString(buf.toByteArray(),Base64.NO_WRAP);
                if(attempt>=1) {
                    Bitmap smaller=Bitmap.createScaledBitmap(bmp,Math.max(1,bmp.getWidth()*3/4),Math.max(1,bmp.getHeight()*3/4),true);
                    if(smaller!=bmp) bmp.recycle();
                    bmp=smaller;
                }
            }
            throw new Message("照片过大，请分批提交。");
        } finally { bmp.recycle(); }
    }
}
