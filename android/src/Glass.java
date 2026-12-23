package io.github.foamfish01.project99;

import android.animation.ValueAnimator;
import android.graphics.*;
import android.graphics.drawable.Drawable;
import android.view.*;
import android.widget.*;
import android.view.animation.PathInterpolator;

// Share a low-resolution frosted copy of the campus across every panel.
// Only the dock samples moving content. No full-screen readback or blur per card.
final class Glass extends Drawable {
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
    private final float d,r;
    private final int tone;
    private final int[] at=new int[2];
    private final Surface host;
    private final RectF box=new RectF();
    private final Matrix transform=new Matrix();
    private final Path shape=new Path();
    private BitmapShader lens;
    private Shader fill,rim,light;
    private final boolean button;

    Glass(Surface host,int radius,int tone,boolean button) {
        this.host=host;
        this.d=host.getResources().getDisplayMetrics().density;
        r=radius*d;
        this.tone=tone;
        this.button=button;
        if(!button&&host.frost!=null)lens=new BitmapShader(host.frost,Shader.TileMode.CLAMP,Shader.TileMode.CLAMP);
    }

    @Override protected void onBoundsChange(Rect rect) {
        if(rect.isEmpty())return;
        box.set(rect);box.inset(d*.85f,d*.85f);
        shape.reset();shape.addRoundRect(box,r,r,Path.Direction.CW);
        int rgb=tone&0xffffff;
        int[] colors;
        if(button&&tone!=Surface.WHITE)colors=new int[]{0xff51c9be,tone,0xff0b5262};
        else if(button)colors=new int[]{0xfaffffff,0xb9f6ffff,0xe4f6ffff};
        else colors=new int[]{0xcaffffff,0x83ffffff,0x98000000|rgb,0xb4ffffff};
        fill=new LinearGradient(0,0,rect.width()*.76f,rect.height(),colors,null,Shader.TileMode.CLAMP);
        rim=new LinearGradient(0,0,rect.width(),rect.height(),
            new int[]{0xffffffff,0x88ffffff,0x25427994,0xd5ffffff,0xfcffffff},null,Shader.TileMode.CLAMP);
        light=new LinearGradient(0,0,0,Math.max(1,Math.min(12*d,rect.height()/3f)),
            0x69ffffff,0x00ffffff,Shader.TileMode.CLAMP);
    }

    @Override public void draw(Canvas c) {
        if(fill==null)return;
        paint.setStyle(Paint.Style.FILL);paint.setShader(null);
        if(lens!=null&&getCallback() instanceof View){
            View v=(View)getCallback();
            v.getLocationInWindow(at);
            int[] base=host.origin;
            float w=host.stage.getWidth(),h=host.stage.getHeight();
            if(w>0&&h>0){
                paint.setShader(lens);
                // Slight optical magnification at the perimeter fades into the central pane.
                int save=c.save();
                c.clipPath(shape);
                for(int i=0;i<3;i++){
                    float scale=i==0?1.17f:i==1?1.08f:1.025f;
                    transform.setScale(w/host.frost.getWidth()*scale,h/host.frost.getHeight()*scale);
                    transform.postTranslate((base[0]-at[0])*scale+box.centerX()*(1-scale),
                                            (base[1]-at[1])*scale+box.centerY()*(1-scale));
                    lens.setLocalMatrix(transform);
                    float edge=i*d*1.45f;
                    paint.setAlpha(i==0?255:190);
                    c.drawRoundRect(box.left+edge,box.top+edge,box.right-edge,box.bottom-edge,r-edge,r-edge,paint);
                }
                c.restoreToCount(save);
                paint.setAlpha(255);
            }
        }
        paint.setShader(fill);c.drawPath(shape,paint);
        paint.setShader(light);c.drawPath(shape,paint);
        paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1.35f*d);
        paint.setShader(rim);c.drawPath(shape,paint);paint.setShader(null);
    }
    @Override public void getOutline(Outline out){out.setRoundRect(getBounds(),r);out.setAlpha(.25f);}
    @Override public void setAlpha(int alpha){}
    @Override public void setColorFilter(ColorFilter filter){}
    @Override public int getOpacity(){return PixelFormat.TRANSLUCENT;}

    static Bitmap sky(Bitmap source,int w,int h) {
        Bitmap out=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
        Canvas c=new Canvas(out);
        Paint p=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
        c.drawColor(0xffa0cce6);
        if(source!=null){
            float k=Math.max((float)w/source.getWidth(),(float)h/source.getHeight());
            float x=(w-source.getWidth()*k)*.64f;
            c.drawBitmap(source,null,new RectF(x,0,x+source.getWidth()*k,source.getHeight()*k),p);
        }
        int[] pixels=new int[w*h];blur(out,pixels,new int[w*h],Math.max(2,w/36));
        p.setShader(new LinearGradient(0,0,w*.32f,h,
            new int[]{0xd3f2fbff,0x567ed3f1,0x6f8ac6ee,0xafaed8ee,0x92b6f4ef},null,Shader.TileMode.CLAMP));
        c.drawRect(0,0,w,h,p);
        p.setShader(new RadialGradient(w*.06f,h*.66f,w*.86f,0x948ff0e0,0,Shader.TileMode.CLAMP));
        c.drawRect(0,0,w,h,p);
        p.setShader(new RadialGradient(w*.93f,h*.83f,w*.7f,0x91ffe0d0,0,Shader.TileMode.CLAMP));
        c.drawRect(0,0,w,h,p);
        return out;
    }
    private static void blur(Bitmap map,int[] a,int[] b,int radius) {
        int w=map.getWidth(),h=map.getHeight();
        map.getPixels(a,0,w,0,0,w,h);
        for(int i=0;i<2;i++){
            pass(a,b,w,h,radius);pass(b,a,h,w,radius);
        }
        map.setPixels(a,0,w,0,0,w,h);
    }
    private static void pass(int[] a,int[] b,int w,int h,int radius){
        int n=radius*2+1;
        for(int y=0;y<h;y++){
            int off=y*w,red=0,green=0,blue=0;
            for(int x=-radius;x<=radius;x++){
                int v=a[off+Math.max(0,Math.min(w-1,x))];
                red+=(v>>16)&255;green+=(v>>8)&255;blue+=v&255;
            }
            for(int x=0;x<w;x++){
                b[x*h+y]=0xff000000|((red/n)<<16)|((green/n)<<8)|(blue/n);
                int plus=a[off+Math.min(w-1,x+radius+1)],minus=a[off+Math.max(0,x-radius)];
                red+=((plus>>16)&255)-((minus>>16)&255);
                green+=((plus>>8)&255)-((minus>>8)&255);
                blue+=(plus&255)-(minus&255);
            }
        }
    }

    static final class Dock extends LinearLayout {
        private final Surface host;
        private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG|Paint.FILTER_BITMAP_FLAG);
        private final Path outline=new Path();
        private final RectF bounds=new RectF();
        private final Glass pill;
        private Bitmap sample;
        private Canvas under;
        private int[] pixels,temp;
        private boolean dirty=true;
        private float position=0,stretch,downX;
        private int selected;
        private ValueAnimator motion;
        private Shader sheen,border;
        Dock(Surface host){
            super(host);this.host=host;
            setOrientation(HORIZONTAL);setGravity(Gravity.CENTER_VERTICAL);
            pill=new Glass(host,30,Surface.WHITE,true);
            setWillNotDraw(false);
        }
        void refresh(){dirty=true;invalidate();}
        private float at(float x) {
            float value=(x-getPaddingLeft())*5/Math.max(1,getWidth()-getPaddingLeft()-getPaddingRight())-.5f;
            return Math.max(0,Math.min(4,value));
        }
        @Override public boolean onInterceptTouchEvent(MotionEvent e) {
            if(e.getActionMasked()==MotionEvent.ACTION_DOWN)downX=e.getX();
            if(e.getActionMasked()==MotionEvent.ACTION_MOVE&&Math.abs(e.getX()-downX)>host.dp(9)){
                if(motion!=null)motion.cancel();
                return true;
            }
            return false;
        }
        @Override public boolean onTouchEvent(MotionEvent e){
            switch(e.getActionMasked()){
                case MotionEvent.ACTION_MOVE:
                    position=at(e.getX());stretch=.64f;invalidate();break;
                case MotionEvent.ACTION_UP:
                    int index=Math.round(at(e.getX()));
                    if(index!=2&&index!=selected&&getChildCount()==5)getChildAt(index).performClick();
                    else move(selected);
                    break;
                case MotionEvent.ACTION_CANCEL:move(selected);break;
            }
            return true;
        }
        void move(int index){
            selected=index;
            refresh();
            if(motion!=null)motion.cancel();
            float start=position;
            if(start==index){stretch=0;return;}
            motion=ValueAnimator.ofFloat(0,1);
            motion.setDuration(390);
            motion.setInterpolator(new PathInterpolator(.18f,.88f,.3f,1f));
            motion.addUpdateListener(a->{
                float t=(Float)a.getAnimatedValue();
                position=start+(index-start)*t;
                stretch=(float)Math.sin(t*Math.PI);
                invalidate();
            });
            motion.start();
        }
        @Override protected void onSizeChanged(int w,int h,int oldW,int oldH){
            if(w<1||h<1)return;
            int sw=Math.max(16,w/10),sh=Math.max(8,h/10);
            sample=Bitmap.createBitmap(sw,sh,Bitmap.Config.ARGB_8888);
            pixels=new int[sw*sh];temp=new int[sw*sh];under=new Canvas(sample);
            float inset=host.dp(1);
            bounds.set(inset,inset,w-inset,h-inset);
            outline.reset();outline.addRoundRect(bounds,h/2f,h/2f,Path.Direction.CW);
            sheen=new LinearGradient(0,0,w,h,new int[]{0xc4ffffff,0x87effaff,0x9cffffff},null,Shader.TileMode.CLAMP);
            border=new LinearGradient(0,0,w,h,new int[]{0xffffffff,0x73ffffff,0xc0ffffff,0xffffffff},null,Shader.TileMode.CLAMP);
            dirty=true;
        }
        @Override protected void onDraw(Canvas c){
            if(sample==null)return;
            int w=getWidth(),h=getHeight();
            if(dirty){
                dirty=false;
                under.drawColor(0xff95c9da);
                int save=under.save();
                under.scale((float)sample.getWidth()/w,(float)sample.getHeight()/h);
                under.translate(-getLeft(),-getTop());
                under.drawBitmap(host.frost,null,host.wallRect,paint);
                host.body.draw(under);
                under.restoreToCount(save);
                blur(sample,pixels,temp,Math.max(2,sample.getHeight()/5));
            }
            int saved=c.save();c.clipPath(outline);
            paint.setStyle(Paint.Style.FILL);paint.setShader(null);paint.setColor(0xffffffff);
            c.drawBitmap(sample,null,bounds,paint);paint.setShader(sheen);c.drawPath(outline,paint);
            c.restoreToCount(saved);
            paint.setShader(border);paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(host.dp(1));c.drawPath(outline,paint);
            paint.setShader(null);paint.setStyle(Paint.Style.FILL);
            float unit=(float)(w-getPaddingLeft()-getPaddingRight())/5;
            float cx=getPaddingLeft()+(position+.5f)*unit;
            int half=Math.round(unit*(.49f+stretch*.12f)),y=host.dp(6)+Math.round(stretch*host.dp(3));
            pill.setBounds(Math.round(cx)-half,y,Math.round(cx)+half,h-y);
            pill.draw(c);
        }
    }
}
