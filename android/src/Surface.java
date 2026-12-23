package io.github.foamfish01.project99;

import android.app.*;
import android.content.*;
import android.content.res.ColorStateList;
import android.graphics.*;
import android.graphics.drawable.*;
import android.net.Uri;
import android.text.*;
import android.view.*;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;

abstract class Surface extends Activity {
    static final int F=-1,W=-2, INK=0xff183447, MUTED=0xff416075, GREEN=0xff076e69,
        WHITE=0xffffffff, MINT=0xffdbf3ef, BLUE=0xff376eab, LILAC=0xff655597,
        PAPER=0xfff3f7fa, LINE=0xffe2eaf1;
    Campus campus;
    FrameLayout body,stage;
    Glass.Dock nav;
    LinearLayout column;
    Bitmap frost;
    final int[] origin=new int[2];
    final Rect wallRect=new Rect();
    Glass pane(int radius){return new Glass(this,radius,0xffe7f6fb,false);}
    Glass jewel(int radius,int tint){return new Glass(this,radius,tint,true);}
    ScrollView scroll;
    int dp(int px){return Math.round(px*getResources().getDisplayMetrics().density);}
    LinearLayout box(boolean horizontal) {
        LinearLayout v=new LinearLayout(this);
        v.setOrientation(horizontal?LinearLayout.HORIZONTAL:LinearLayout.VERTICAL);
        if(horizontal) v.setGravity(Gravity.CENTER_VERTICAL);
        return v;
    }
    LinearLayout col(){return box(false);}
    LinearLayout row(){return box(true);}
    <T extends View>T add(LinearLayout parent,T v,int width,int height,int top,int start,float weight) {
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(width>0?dp(width):width,height>0?dp(height):height,weight);
        lp.topMargin=dp(top); lp.leftMargin=dp(start);
        parent.addView(v,lp);
        return v;
    }
    <T extends View>T put(LinearLayout parent,T v,int top){return add(parent,v,F,W,top,0,0);}
    <T extends View>T put(LinearLayout parent,T v){return put(parent,v,0);}
    <T extends View>T flex(LinearLayout parent,T v,int gap){return add(parent,v,0,W,0,gap,1);}
    void inset(View v,int x,int y){v.setPadding(dp(x),dp(y),dp(x),dp(y));}
    GradientDrawable round(int color,int radius) {
        GradientDrawable bg=new GradientDrawable();
        bg.setColor(color);bg.setCornerRadius(dp(radius));
        return bg;
    }
    GradientDrawable gradient(int first,int last,int radius) {
        GradientDrawable bg=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{first,last});
        bg.setCornerRadius(dp(radius));
        return bg;
    }
    void click(View v,Runnable action){
        v.setOnClickListener(x->action.run());
        v.setFocusable(true);
        v.setForeground(new RippleDrawable(ColorStateList.valueOf(0x24066f75),null,round(WHITE,18)));
    }
    TextView text(String value,int size,int color,boolean bold) {
        TextView t=new TextView(this);
        t.setText(value); t.setTextSize(size); t.setTextColor(color);
        if(bold)t.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        t.setGravity(Gravity.CENTER_VERTICAL);
        t.setIncludeFontPadding(false);
        t.setLineSpacing(dp(3),1f);
        return t;
    }
    TextView label(String s){return text(s,13,MUTED,false);}
    TextView button(String s,int color,int bg,Runnable action) {
        TextView v=text(s,14,color,true);v.setGravity(Gravity.CENTER);
        v.setMinHeight(dp(44)); inset(v,14,8);v.setBackground(bg==GREEN||bg==WHITE||bg==0xefffffff?jewel(23,bg==GREEN?GREEN:WHITE):round(bg,18));click(v,action);
        return v;
    }
    TextView mainButton(String s,Runnable go){return button(s,WHITE,GREEN,go);}
    ImageView icon(String name,int color,int size) {
        ImageView v=new ImageView(this);
        v.setImageResource(getResources().getIdentifier("i_"+name,"drawable",getPackageName()));
        v.setColorFilter(color);
        v.setScaleType(ImageView.ScaleType.FIT_CENTER);
        v.setMinimumWidth(dp(size));v.setMinimumHeight(dp(size));
        return v;
    }
    ImageView tool(String name,String title,int color,int bg,Runnable action) {
        ImageView v=icon(name,color,22);v.setContentDescription(title);inset(v,11,11);
        v.setBackground(bg==WHITE?jewel(24,WHITE):round(bg,24));click(v,action);return v;
    }
    LinearLayout panel(){
        LinearLayout v=col();inset(v,16,16);v.setBackground(pane(22));return v;
    }
    LinearLayout cell(String glyph,String title,String info,int color,Runnable go) {
        LinearLayout r=row();r.setBackground(pane(20));inset(r,13,11);
        ImageView mark=icon(glyph,color,22);mark.setBackground(round((color&0xffffff)|0x16000000,13));
        inset(mark,10,10);add(r,mark,42,42,0,0,0);
        LinearLayout body=flex(r,col(),12);
        put(body,text(title,16,INK,true));
        if(!info.isEmpty())put(body,label(info),5);
        add(r,icon("arrow",MUTED,18),18,18,0,6,0);
        click(r,go);return r;
    }
    EditText field(String hint,int lines,int length) {
        EditText v=new EditText(this);
        v.setHint(hint);v.setHintTextColor(MUTED);v.setTextColor(INK);v.setTextSize(16);
        v.setSingleLine(lines==1);v.setMinLines(lines);
        v.setGravity(Gravity.START|(lines==1?Gravity.CENTER_VERTICAL:Gravity.TOP));
        v.setFilters(new InputFilter[]{new InputFilter.LengthFilter(length)});
        v.setBackground(pane(18));inset(v,15,14);return v;
    }
    LinearLayout header(String title,boolean back) {
        LinearLayout r=put(column,row());
        if(back)add(r,tool("back","返回",INK,WHITE,this::onBackPressed),44,44,0,0,0);
        TextView h=flex(r,text(title,back?20:26,INK,true),back?10:0);h.setMinHeight(dp(46));
        h.setMaxLines(2);h.setEllipsize(TextUtils.TruncateAt.END);
        return r;
    }
    void heading(String title){put(column,text(title,18,INK,true),18);}
    void shell(Bitmap cover){
        stage=new FrameLayout(this);
        frost=Glass.sky(cover,160,324);
        ImageView sky=new ImageView(this);sky.setScaleType(ImageView.ScaleType.FIT_XY);sky.setImageBitmap(frost);
        stage.addView(sky,new FrameLayout.LayoutParams(F,F));
        body=new FrameLayout(this);stage.addView(body,new FrameLayout.LayoutParams(F,F));
        nav=new Glass.Dock(this);
        inset(nav,8,7);nav.setElevation(dp(8));
        nav.setOutlineProvider(new ViewOutlineProvider(){
            @Override public void getOutline(View v,Outline o){
                o.setRoundRect(0,0,v.getWidth(),v.getHeight(),dp(38));o.setAlpha(.42f);
            }
        });
        FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(F,dp(72),Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
        lp.setMargins(dp(12),0,dp(12),dp(12));stage.addView(nav,lp);
        stage.addOnLayoutChangeListener((v,l,t,r,b,ol,ot,or,ob)->{
            v.getLocationInWindow(origin);wallRect.set(0,0,r-l,b-t);nav.refresh();
        });
        setContentView(stage);
    }
    void page(boolean hideNav){
        View focus=getCurrentFocus();
        if(focus!=null)((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(focus.getWindowToken(),0);
        nav.setVisibility(hideNav?View.GONE:View.VISIBLE);
        body.removeAllViews();
        scroll=new ScrollView(this);scroll.setVerticalScrollBarEnabled(false);
        column=col();column.setPadding(dp(18),dp(14),dp(18),dp(hideNav?36:108));
        scroll.addView(column,new ScrollView.LayoutParams(F,W));
        scroll.setOnScrollChangeListener((v,x,y,ox,oy)->nav.refresh());
        int width=getResources().getDisplayMetrics().widthPixels>dp(730)?dp(730):F;
        body.addView(scroll,new FrameLayout.LayoutParams(width,F,Gravity.CENTER_HORIZONTAL));
        scroll.postDelayed(nav::refresh,230);
        scroll.setAlpha(0.3f);scroll.setTranslationY(dp(7));scroll.animate().alpha(1).translationY(0).setDuration(190).start();
    }
    void toast(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
    void browser(String url){
        try {startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url)));}
        catch(ActivityNotFoundException e){toast("未找到浏览器");}
    }
    void share(String hash) {
        startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain")
            .putExtra(Intent.EXTRA_TEXT,"Project99 · 留在马场道99号的回忆\n"+AppSite.LIVE+"#"+hash),"分享回忆"));
    }
    void choose(String title,String[] choices,java.util.function.IntConsumer selected){
        Dialog sheet=new Dialog(this);
        sheet.requestWindowFeature(Window.FEATURE_NO_TITLE);
        LinearLayout content=col();content.setBackground(pane(28));inset(content,16,14);
        LinearLayout heading=put(content,row());
        flex(heading,text(title,21,INK,true),4);
        add(heading,tool("close","关闭",INK,WHITE,sheet::dismiss),44,44,0,0,0);
        ScrollView list=new ScrollView(this);
        LinearLayout options=col();list.addView(options,new FrameLayout.LayoutParams(F,W));
        for(int i=0;i<choices.length;i++){
            int index=i;
            LinearLayout option=put(options,row(),7);
            inset(option,16,13);option.setBackground(jewel(20,WHITE));
            flex(option,text(choices[i],16,INK,true),0);
            add(option,icon("arrow",GREEN,18),18,18,0,8,0);
            click(option,()->{sheet.dismiss();selected.accept(index);});
        }
        int maxHeight=Math.round(getResources().getDisplayMetrics().heightPixels*.58f);
        add(content,list,F,choices.length*dp(60)>maxHeight?Math.round(maxHeight/getResources().getDisplayMetrics().density):W,6,0,0);
        FrameLayout container=new FrameLayout(this);inset(container,12,14);
        container.addView(content,new FrameLayout.LayoutParams(F,W));
        sheet.setContentView(container);
        Window window=sheet.getWindow();
        window.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        window.setGravity(Gravity.BOTTOM);window.setDimAmount(.3f);
        window.setWindowAnimations(android.R.style.Animation_Dialog);
        sheet.setCanceledOnTouchOutside(true);sheet.show();
        window.setLayout(Math.min(getResources().getDisplayMetrics().widthPixels,dp(580)),W);
    }
}
