package io.github.foamfish01.project99;

import android.app.*;
import android.content.*;
import android.content.res.AssetFileDescriptor;
import android.graphics.*;
import android.graphics.drawable.*;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.text.*;
import android.util.*;
import android.view.*;
import android.widget.*;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.*;

public final class MainActivity extends Surface {
    private final ExecutorService work=Executors.newFixedThreadPool(3);
    private final ExecutorService pictures=Executors.newFixedThreadPool(3);
    private final LruCache<String,Bitmap> images=new LruCache<String,Bitmap>(12*1024*1024){
        @Override protected int sizeOf(String key,Bitmap bmp){return bmp.getByteCount();}
    };
    private int tab,year=2026;
    private volatile int screen;
    private boolean offline,sending;
    private JSONObject counts;
    private String board="",section="home";
    private Bitmap cover;
    private MediaPlayer player;
    private String playing="";
    private int lastOffset;
    private Runnable jump;
    private final List<Uri> selection=new ArrayList<>();
    private LinearLayout previews;
    private long replyId;
    private String draftKey,composeBoard;
    private EditText writing,signature,place;
    private CheckBox permission;
    private TextView send;

    private final String[] tabs={"首页","话题","发布","班级","相册"};
    private final String[] glyphs={"home","book","plus","folder","photo"};

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        campus=new Campus(this);
        try(InputStream in=getAssets().open("campus.webp")) {cover=BitmapFactory.decodeStream(in);}
        catch(IOException ignored){}
        year=campus.prefs.getInt("year",2026);
        shell(cover);
        if(state==null) launch(getIntent());
        else{
            offline=state.getBoolean("offline");
            tab=state.getInt("tab");
            board=state.getString("board","");
            if(!board.isEmpty())thread(board,false);else root(tab);
        }
    }
    @Override protected void onSaveInstanceState(Bundle state){
        state.putBoolean("offline",offline);state.putInt("tab",tab);state.putString("board",board);
        super.onSaveInstanceState(state);
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        if(!sending&&!"compose".equals(section)&&!Intent.ACTION_MAIN.equals(intent.getAction()))launch(intent);
    }
    private void launch(Intent intent){
        String prefix=getPackageName()+".",action=intent.getAction();
        offline=(prefix+"reader").equals(action);
        root(offline?1:(prefix+"wall").equals(action)?4:(prefix+"classes").equals(action)?3:0);
    }
    private void start(String where){
        jump=null;screen++;section=where;page("compose".equals(where));
        nav.removeAllViews();nav.move(tab);
        for(int i=0;i<5;i++){
            int index=i;
            boolean active=tab==i;
            LinearLayout item=col();item.setGravity(Gravity.CENTER);item.setContentDescription(tabs[i]);
            item.setSelected(active);
            if(i==2){
                ImageView plus=icon("plus",WHITE,26);inset(plus,12,12);
                plus.setBackground(jewel(27,GREEN));
                plus.setElevation(dp(3));add(item,plus,50,50,0,0,0);
                click(item,()->{if(section.equals("thread"))compose(board,0);else if(tab==4)compose("wall",0);else destinations();});
            }else{
                int tone=active?GREEN:MUTED;
                ImageView mark=icon(glyphs[i],tone,22);
                inset(mark,10,3);
                add(item,mark,48,29,0,0,0);
                TextView title=text(tabs[i],12,tone,active);title.setGravity(Gravity.CENTER);
                put(item,title,3);click(item,()->{lastOffset=0;root(index);});
            }
            add(nav,item,0,58,0,0,1);
        }
    }
    private void root(int index){
        tab=index;board="";
        if(index==0)home();
        if(index==1)topics();
        if(index==3)rooms();
        if(index==4)wall();
    }
    @Override public void onBackPressed(){
        if(sending){toast("正在提交，请稍候");return;}
        if(section.equals("compose")){
            if(!selection.isEmpty())new AlertDialog.Builder(this).setTitle("退出编辑？")
                .setMessage("正文已保存在本机。下次需要重新选择照片。")
                .setNegativeButton("继续编辑",null).setPositiveButton("退出",(d,w)->closeEditor()).show();
            else closeEditor();
        }else if(section.equals("thread")){
            int y=lastOffset;
            root(tab);
            ScrollView v=scroll;v.post(()->v.scrollTo(0,y));
        }else if(!section.equals("home"))root(0);
        else finish();
    }
    private void run(Callable<Object> task,Consumer<Object> success,Consumer<Exception> failed){
        int version=screen;
        work.execute(()->{
            try{
                Object data=task.call();
                runOnUiThread(()->{if(version==screen&&!isDestroyed())success.accept(data);});
            }catch(Exception e){
                runOnUiThread(()->{if(version==screen&&!isDestroyed())failed.accept(e);});
            }
        });
    }
    private void home(){
        start("home");
        LinearLayout top=put(column,row());
        ImageView mark=new ImageView(this);
        mark.setImageResource(getResources().getIdentifier("plane","drawable",getPackageName()));
        mark.setBackground(gradient(0xff3bafd1,0xff115976,12));
        add(top,mark,38,38,0,0,0);
        flex(top,text("Project99",23,INK,true),10);
        add(top,tool("music","校园点歌台",GREEN,WHITE,this::music),44,44,0,4,0);
        add(top,tool("tune","设置",INK,WHITE,this::settings),44,44,0,8,0);

        FrameLayout hero=add(column,new FrameLayout(this){
            private final Path mask=new Path();
            @Override protected void onSizeChanged(int w,int h,int ow,int oh){
                mask.reset();mask.addRoundRect(0,0,w,h,dp(26),dp(26),Path.Direction.CW);
            }
            @Override protected void dispatchDraw(Canvas canvas){
                int saved=canvas.save();canvas.clipPath(mask);super.dispatchDraw(canvas);canvas.restoreToCount(saved);
            }
        },F,214,17,0,0);
        GradientDrawable border=round(Color.TRANSPARENT,26);
        border.setStroke(dp(1),0xcaffffff);
        hero.setBackground(round(INK,26));hero.setForeground(border);hero.setClipToOutline(true);
        ImageView art=new ImageView(this);art.setScaleType(ImageView.ScaleType.CENTER_CROP);art.setImageBitmap(cover);
        hero.addView(art,new FrameLayout.LayoutParams(F,F));
        LinearLayout face=col();face.setGravity(Gravity.BOTTOM);inset(face,21,20);
        face.setBackground(new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM,new int[]{0x12031b34,0x44092440,0xed092b44}));
        put(face,text("天津市新华中学   /   校园回忆录",12,0xffe6f6fc,true));
        TextView title=put(face,text("留在马场道99号的回忆",24,WHITE,true),8);
        title.setShadowLayer(dp(6),0,dp(1),0xb20a233d);
        title.setAutoSizeTextTypeUniformWithConfiguration(17,24,1,TypedValue.COMPLEX_UNIT_SP);
        title.setSingleLine();title.setHorizontallyScrolling(false);
        add(face,button("翻开回忆录    →",INK,0xefffffff,()->root(1)),W,W,17,0,0);
        hero.addView(face,new FrameLayout.LayoutParams(F,F));
        if(offline)put(column,button("正在离线阅读   ·   返回在线版",GREEN,MINT,()->{offline=false;root(0);}),12);
        LinearLayout quick=put(column,row(),16);
        quickTile(quick,0,"folder","班级专区",!campus.prefs.getString("favorite","").isEmpty()?campus.title(campus.prefs.getString("favorite","c1")):"2026 至 2028 届",GREEN,0xffdaf2ee,()->{
            String favorite=campus.prefs.getString("favorite","");
            if(favorite.isEmpty())root(3);
            else{tab=3;year=favorite.length()<4?2026:Integer.parseInt(favorite.substring(1,5));lastOffset=0;thread(favorite,false);}
        });
        quickTile(quick,12,"photo","照片墙","看看大家的新华",BLUE,0xffe4edfc,()->root(4));
        heading("校园拾光");
        put(column,cell("spark","随机翻一页","回到那年，看看同学们写了什么",LILAC,
            ()->thread(Campus.topic(new Random().nextInt(19)),false)),10);
        put(column,cell("cube","新华中学复原计划","上传仅供建模的校园照片",GREEN,()->thread("photos",false)),9);
        put(column,cell("pin","校园漫游","在浏览器中打开 XH Rebuild",BLUE,()->browser("https://foamfish01.github.io/Xinhua-Rebuild/")),9);
        TextView foot=put(column,label("2026 届  Foamfish01"),12);foot.setGravity(Gravity.CENTER);
        click(foot,()->browser("https://github.com/Foamfish01/Xinhua-Memories"));
    }
    private void quickTile(LinearLayout parent,int gap,String glyph,String name,String hint,int tone,int tint,Runnable go){
        LinearLayout tile=flex(parent,col(),gap);inset(tile,14,14);tile.setBackground(new Glass(this,22,tint,false));
        LinearLayout head=put(tile,row());
        add(head,icon(glyph,tone,25),25,25,0,0,0);
        flex(head,new View(this),0);add(head,icon("arrow",tone,18),18,18,0,0,0);
        put(tile,text(name,17,INK,true),11);
        TextView info=put(tile,label(hint),4);info.setSingleLine();info.setEllipsize(TextUtils.TruncateAt.END);
        click(tile,go);
    }
    private void settings(){
        start("settings");header("设置",true);
        heading("阅读");
        put(column,cell("book",offline?"返回在线版":"离线回忆录",offline?"重新读取最新留言":"仅读取内置原文档，草稿保存在本机",GREEN,
            ()->{offline=!offline;counts=null;root(offline?1:0);}),10);
        int size=campus.prefs.getInt("size",16);
        put(column,cell("tune","正文字号",size+" sp",BLUE,()->choose("正文字号",new String[]{"小号","标准","大号","特大"},i->{
            campus.prefs.edit().putInt("size",14+i*2).apply();settings();
        })),9);
        boolean dense=campus.prefs.getBoolean("dense",false);
        put(column,cell("tune","紧凑楼层",dense?"已开启，点按恢复标准间距":"缩小留言之间的间距",GREEN,()->{
            campus.prefs.edit().putBoolean("dense",!dense).apply();settings();
        }),9);
        heading("Project99");
        put(column,cell("share","分享给同学","发送网站链接",GREEN,()->share("home")),10);
        put(column,cell("edit","使用 GitHub 署名","登录与发帖在系统浏览器中完成",BLUE,()->browser(AppSite.LIVE)),9);
        put(column,cell("spark","版本与开源代码","Project99  2.0.0",LILAC,()->browser("https://github.com/Foamfish01/Xinhua-Memories/releases")),9);
        put(column,label("匿名投稿的撤回凭据和文字草稿仅保存在本应用中。卸载或清除数据后无法找回。"),18);
    }
    private static void watch(EditText input,Consumer<String> change){
        input.addTextChangedListener(new TextWatcher(){
            public void beforeTextChanged(CharSequence s,int a,int b,int c){}
            public void onTextChanged(CharSequence s,int a,int b,int c){}
            public void afterTextChanged(Editable e){change.accept(e.toString());}
        });
    }
    private void updateCounts(Map<String,TextView> labels){
        Consumer<JSONObject> display=values->{for(String id:labels.keySet()){
            int n=values.optInt(id);labels.get(id).setText(n>0?n+" 条":"等你来写");
        }};
        if(counts!=null)display.accept(counts);
        if(offline||counts!=null)return;
        run(()->campus.get("counts"),data->{
            if(data instanceof JSONObject&&!((JSONObject)data).optBoolean("archiveOnly")){
                counts=(JSONObject)data;display.accept(counts);
            }
        },e->{});
    }
    private void topics(){
        start("topics");
        LinearLayout head=header(offline?"离线回忆录":"回忆话题",false);
        add(head,tool(offline?"reload":"share",offline?"恢复联网":"分享",GREEN,WHITE,()->{
            if(offline){offline=false;root(1);}else share("topics");
        }),44,44,0,8,0);
        EditText search=put(column,field("搜索话题",1,50),12);
        LinearLayout list=put(column,col(),6);
        Map<String,TextView> labels=new HashMap<>();
        for(int i=0;i<19;i++){
            String id=Campus.topic(i);String title=campus.title(id);
            LinearLayout r=put(list,row(),9);inset(r,12,15);r.setBackground(pane(19));
            TextView no=text(i==18?"食":String.format(Locale.US,"%02d",i+1),15,GREEN,true);
            no.setGravity(Gravity.CENTER);no.setBackground(round(MINT,14));add(r,no,40,40,0,0,0);
            LinearLayout main=flex(r,col(),12);
            put(main,text(title,16,INK,true));
            String hint=campus.topics.optJSONArray(i).optString(1);
            put(main,label(hint),5);
            TextView count=label("");labels.put(id,count);add(r,count,W,W,0,6,0);
            r.setTag(title+hint);click(r,()->thread(id,false));
        }
        TextView none=put(column,label("没有找到这个话题"),14);none.setVisibility(View.GONE);
        watch(search,query->{
            int n=0;
            for(int i=0;i<list.getChildCount();i++){
                View v=list.getChildAt(i);boolean hit=v.getTag().toString().contains(query.trim());
                v.setVisibility(hit?View.VISIBLE:View.GONE);if(hit)n++;
            }
            none.setVisibility(n==0?View.VISIBLE:View.GONE);
        });
        updateCounts(labels);
    }
    private void rooms(){
        start("classes");header("班级专区",false);
        LinearLayout years=put(column,row(),16);inset(years,4,4);years.setBackground(pane(26));
        for(int y=2026;y<=2028;y++){
            final int selected=y;
            flex(years,button(y+" 届",year==y?GREEN:MUTED,year==y?WHITE:Color.TRANSPARENT,()->{
                year=selected;campus.prefs.edit().putInt("year",year).apply();rooms();
            }),0);
        }
        put(column,label("长按班级，可将它固定在首页"),15);
        Map<String,TextView> labels=new HashMap<>();
        LinearLayout line=null;
        String pinned=campus.prefs.getString("favorite","");
        for(int i=1;i<=15;i++){
            if(i%3==1)line=put(column,row(),12);
            if(i>13){flex(line,new View(this),10);continue;}
            String id=Campus.room(year,i);boolean selected=pinned.equals(id);
            int tone=year==2026?GREEN:year==2027?BLUE:LILAC;
            LinearLayout tile=flex(line,col(),i%3==1?0:10);
            tile.setBackground(selected?jewel(21,tone):pane(21));inset(tile,12,9);
            add(tile,icon(selected?"pin":"folder",selected?WHITE:tone,22),24,24,0,0,0);
            put(tile,text(i+" 班",18,selected?WHITE:INK,true),9);
            labels.put(id,put(tile,text("留言",12,selected?WHITE:MUTED,false),4));
            click(tile,()->thread(id,false));
            tile.setOnLongClickListener(v->{
                campus.prefs.edit().putString("favorite",selected?"":id).apply();
                toast(selected?"已取消固定":"已固定到首页");rooms();return true;
            });
        }
        updateCounts(labels);
    }

    private boolean dense(){return campus.prefs.getBoolean("dense",false);}
    private void thread(String id,boolean end){
        if(!section.equals("thread")&&!section.equals("compose")&&scroll!=null)lastOffset=scroll.getScrollY();
        board=id;
        start("thread");
        LinearLayout head=header(campus.title(id),true);
        add(head,tool("reload","重新加载",GREEN,WHITE,()->thread(id,false)),44,44,0,6,0);
        if(!id.equals("photos"))add(head,tool("share","分享分区",GREEN,WHITE,()->share(id)),44,44,0,6,0);
        boolean model=id.equals("photos");
        if(model)put(column,label("这里的图片只交给建模团队。下方只列出本机提交的建模照片。"),12);
        LinearLayout actions=put(column,row(),13);
        flex(actions,mainButton(model?"提交建模照片":offline?"写本机草稿":"写回忆",()->compose(id,0)),0);
        jump=null;
        if(!model)flex(actions,button("跳至末尾",GREEN,WHITE,()->{if(jump!=null)jump.run();}),10);
        load(id,end);
    }

    private void wall(){
        start("wall");
        LinearLayout head=header("照片墙",false);
        add(head,tool("reload","重新加载",GREEN,WHITE,this::wall),44,44,0,6,0);
        add(head,tool("share","分享相册",GREEN,WHITE,()->share("wall")),44,44,0,8,0);
        LinearLayout buttons=put(column,row(),14);
        flex(buttons,mainButton("上传照片",()->compose("wall",0)),0);
        flex(buttons,button("仅供建模",BLUE,WHITE,()->thread("photos",false)),10);
        load("wall",false);
    }
    private void load(String id,boolean end){
        TextView status=put(column,label("正在翻开回忆录…"),16);
        if(offline){fallback(id,status);return;}
        run(()->campus.get("board%2F"+id),data->{
            if(data instanceof JSONArray)display((JSONArray)data,id,status,false,end);
            else fallback(id,status);
        },e->fallback(id,status));
    }
    private void fallback(String id,TextView status){
        status.setText(offline?"离线阅读中":"暂时无法连接。下面只显示原文档。");
        if(!offline||id.equals("wall")||id.equals("photos"))
            put(column,button(offline?"返回在线版":"重新连接",GREEN,MINT,()->{
                offline=false;if(id.equals("wall"))wall();else thread(id,false);
            }),10);
        if(id.equals("wall")||id.equals("photos")){
            status.setText("连接网络后才能查看照片。");return;
        }
        run(()->campus.archived(id),rows->display((JSONArray)rows,id,status,true,false),
            err->status.setText("无法打开本机归档"));
    }
    private void display(JSONArray notes,String id,TextView status,boolean archived,boolean end){
        status.setText((archived?"原文档   ·   ":"")+notes.length()+" 条"+(id.equals("wall")||id.equals("photos")?"投稿":"回忆"));
        if(notes.length()==0)put(column,cell("edit",archived?"本页暂无归档":"写下第一条回忆",
            id.equals("photos")?"为校园复原提供素材":archived?"可以先保留一份本机草稿":"在这里留下你的校园记忆",GREEN,()->compose(id,0)),14);
        if(id.equals("wall")){gallery(notes);return;}
        LinearLayout list=put(column,col(),4);
        renderBatch(notes,id,list,0,end);
    }
    private void renderBatch(JSONArray records,String id,LinearLayout list,int offset,boolean end){
        int stop=end?records.length():Math.min(records.length(),offset+25);
        for(int i=offset;i<stop;i++){
            JSONObject note=records.optJSONObject(i);
            if(note==null) continue;
            LinearLayout card=put(list,panel(),dense()?6:13);
            if(dense())inset(card,13,9);
            entry(card,note,id,false);
            JSONArray replies=note.optJSONArray("replies");
            if(replies==null)continue;
            for(int j=0;j<replies.length();j++){
                JSONObject reply=replies.optJSONObject(j);if(reply==null)continue;
                LinearLayout box=put(card,col(),8);box.setBackground(round(0x70ffffff,13));inset(box,12,10);
                entry(box,reply,id,true);
            }
        }
        if(stop<records.length()){
            TextView more=put(list,button("继续阅读  ·  还有 "+(records.length()-stop)+" 条",GREEN,MINT,()->{}),16);
            click(more,()->{list.removeView(more);renderBatch(records,id,list,stop,false);});
            jump=()->{list.removeView(more);renderBatch(records,id,list,stop,true);};
        }else{
            ScrollView target=scroll;jump=()->target.post(()->target.fullScroll(View.FOCUS_DOWN));
            if(end)jump.run();
        }
    }
    private String author(JSONObject n){
        String name=n.optString("signature","");
        return (name.isEmpty()?"匿名":name)+(n.optBoolean("mine")?" · 我":"");
    }
    private String stamp(JSONObject n){
        String s=n.optString("stamp","");
        if(s.equals("archive"))return "原文档";
        try{return java.time.Instant.parse(s).atZone(java.time.ZoneId.systemDefault())
            .format(java.time.format.DateTimeFormatter.ofPattern("yyyy.MM.dd HH:mm"));}
        catch(Exception ignored){return "";}
    }
    private void entry(LinearLayout parent,JSONObject n,String id,boolean reply){
        long key=n.optLong("id");
        LinearLayout meta=put(parent,row());
        TextView name=flex(meta,text(author(n),13,GREEN,true),0);name.setMaxLines(2);
        add(meta,label(stamp(n)),W,W,0,3,0);
        String content=n.optString("content","");
        if(!content.isEmpty()){
            TextView text=put(parent,text(content,campus.prefs.getInt("size",16)-(reply?1:0),INK,false),dense()?5:10);
            text.setLineSpacing(dp(dense()?2:5),1);text.setTextIsSelectable(true);
        }
        JSONArray photos=n.optJSONArray("photos");
        if(photos!=null&&photos.length()>0){
            LinearLayout line=null;
            for(int i=0;i<photos.length();i++){
                if(i%3==0)line=put(parent,row(),9);
                JSONObject photo=photos.optJSONObject(i);
                if(photo==null)continue;
                ImageView pic=preview(line,photo,78,i%3==0?0:6);
                click(pic,()->showPhoto(photo,content));
            }
        }
        if(n.optBoolean("mine")||(!reply&&!id.equals("photos"))){
            LinearLayout actions=put(parent,row(),4);
            if(n.optBoolean("mine"))add(actions,button("撤回",MUTED,0,()->withdraw(id,key)),W,W,0,0,0);
            flex(actions,new View(this),0);
            if(!reply&&!id.equals("photos"))add(actions,button(offline?"写回复草稿":"回复",GREEN,0,()->compose(id,key)),W,W,0,0,0);
        }
    }
    private void withdraw(String id,long key){
        new AlertDialog.Builder(this).setTitle("撤回这条投稿？")
            .setMessage("相关回复和图片也会被删除。")
            .setNegativeButton("取消",null).setPositiveButton("撤回",(d,w)->{
                run(()->campus.call("notes%2F"+key,"DELETE",null),result->{
                    counts=null;toast("已撤回");if(id.equals("wall"))wall();else thread(id,false);
                },e->toast(e instanceof Campus.Message?e.getMessage():"撤回未确认，请刷新核对。"));
            }).show();
    }
    private void gallery(JSONArray records){
        LinearLayout row=null;
        for(int i=0;i<records.length();i++){
            JSONObject note=records.optJSONObject(i);if(note==null)continue;
            if(i%2==0)row=put(column,row(),12);
            LinearLayout card=flex(row,col(),i%2==0?0:10);card.setBackground(pane(18));inset(card,7,7);
            JSONArray photos=note.optJSONArray("photos");if(photos==null||photos.length()==0)continue;
            String caption=note.optString("content","");
            for(int j=0;j<photos.length();j++){
                JSONObject photo=photos.optJSONObject(j);if(photo==null)continue;
                ImageView image=preview(card,photo,140,0);click(image,()->showPhoto(photo,caption));
                if(photo.optBoolean("hidden"))put(card,label("已下架 · 仅自己可见"),4);
            }
            if(!caption.isEmpty())put(card,text(caption,14,INK,true),7);
            put(card,label(author(note)),6);
            if(note.optBoolean("mine"))put(card,button("撤回",MUTED,0,()->withdraw("wall",note.optLong("id"))));
        }
        if(row!=null&&row.getChildCount()==1)flex(row,new View(this),10);
    }

    private ImageView preview(LinearLayout parent,JSONObject photo,int height,int gap){
        ImageView image=new ImageView(this);image.setBackground(round(LINE,13));image.setClipToOutline(true);
        image.setScaleType(ImageView.ScaleType.CENTER_CROP);
        image.setContentDescription("查看大图 "+photo.optString("location"));
        boolean horizontal=parent.getOrientation()==LinearLayout.HORIZONTAL;
        add(parent,image,horizontal?height:F,height,horizontal?0:5,gap,0);
        long id=photo.optLong("id");
        image.addOnAttachStateChangeListener(new View.OnAttachStateChangeListener(){
            @Override public void onViewAttachedToWindow(View v){
                image.removeOnAttachStateChangeListener(this);
                image.post(()->fetchImage(image,id,true,null));
            }
            @Override public void onViewDetachedFromWindow(View v){}
        });
        return image;
    }
    private void fetchImage(ImageView image,long id,boolean small,TextView status){
        if(isDestroyed()||!image.isAttachedToWindow())return;
        String cacheKey=String.valueOf(id);
        Bitmap thumb=images.get(cacheKey);
        if(thumb!=null){image.setImageBitmap(thumb);if(small)return;}
        int version=screen;
        pictures.execute(()->{
            if(version!=screen)return;
            try{
                Bitmap pic=campus.photo(id,small);
                runOnUiThread(()->{
                    if(version!=screen||!image.isAttachedToWindow())return;
                    if(small)images.put(cacheKey,pic);
                    image.setImageBitmap(pic);if(status!=null)status.setVisibility(View.GONE);
                });
            }catch(Exception ex){runOnUiThread(()->{
                if(!image.isAttachedToWindow())return;
                if(status!=null)status.setText("大图加载失败，点此重试");
                else image.setImageResource(android.R.drawable.ic_menu_gallery);
            });}
        });
    }
    private void showPhoto(JSONObject photo,String caption){
        Dialog dialog=new Dialog(this,android.R.style.Theme_Material_NoActionBar);
        FrameLayout frame=new FrameLayout(this);
        frame.setBackgroundColor(0xff0b1925);
        ImageView image=new ImageView(this);image.setScaleType(ImageView.ScaleType.FIT_CENTER);
        frame.addView(image,new FrameLayout.LayoutParams(F,F));
        LinearLayout head=row();inset(head,14,14);
        add(head,tool("close","关闭大图",WHITE,0x55385772,dialog::dismiss),45,45,0,0,0);
        frame.addView(head,new FrameLayout.LayoutParams(F,W,Gravity.TOP));
        String where=photo.optString("location","");
        LinearLayout bottom=col();inset(bottom,18,16);bottom.setBackgroundColor(0x880a1927);
        TextView status=put(bottom,text("正在载入大图…",14,WHITE,false));
        click(status,()->fetchImage(image,photo.optLong("id"),false,status));
        TextView description=put(bottom,text(where.isEmpty()?caption:where,15,WHITE,false));
        description.setMaxLines(4);
        frame.addView(bottom,new FrameLayout.LayoutParams(F,W,Gravity.BOTTOM));
        ScaleGestureDetector zoom=new ScaleGestureDetector(this,new ScaleGestureDetector.SimpleOnScaleGestureListener(){
            @Override public boolean onScale(ScaleGestureDetector d){
                float scale=Math.max(1,Math.min(4,image.getScaleX()*d.getScaleFactor()));
                image.setScaleX(scale);image.setScaleY(scale);return true;
            }
        });
        GestureDetector gestures=new GestureDetector(this,new GestureDetector.SimpleOnGestureListener(){
            @Override public boolean onDown(MotionEvent e){return true;}
            @Override public boolean onDoubleTap(MotionEvent e){
                float s=image.getScaleX()>1?1:2.2f;
                image.animate().scaleX(s).scaleY(s).translationX(0).translationY(0).setDuration(180);return true;
            }
            @Override public boolean onScroll(MotionEvent e,MotionEvent now,float dx,float dy){
                float s=image.getScaleX()-1;
                float x=frame.getWidth()*s/2,y=frame.getHeight()*s/2;
                image.setTranslationX(Math.max(-x,Math.min(x,image.getTranslationX()-dx)));
                image.setTranslationY(Math.max(-y,Math.min(y,image.getTranslationY()-dy)));return true;
            }
        });
        frame.setOnTouchListener((v,e)->{zoom.onTouchEvent(e);gestures.onTouchEvent(e);return true;});
        dialog.setContentView(frame);dialog.show();image.post(()->fetchImage(image,photo.optLong("id"),false,status));
    }

    private void destinations(){
        choose("写在哪里？",new String[]{"回忆话题","班级专区","公开照片墙","仅供建模的照片"},i->{
            if(i==0){
                String[] choices=new String[19];
                for(int j=0;j<19;j++)choices[j]=campus.title(Campus.topic(j));
                choose("回忆话题",choices,j->compose(Campus.topic(j),0));
            }else if(i==1){
                choose("选择毕业届别",new String[]{"2026 届","2027 届","2028 届"},y->{
                    String[] labels=new String[13];
                    for(int j=0;j<13;j++)labels[j]=(j+1)+" 班";
                    choose((2026+y)+" 届",labels,j->compose(Campus.room(2026+y,j+1),0));
                });
            }else compose(i==2?"wall":"photos",0);
        });
    }
    private void compose(String id,long parent){
        boolean model=id.equals("photos"),wall=id.equals("wall");
        if(offline&&(wall||model)){
            new AlertDialog.Builder(this).setTitle("照片需要联网提交")
                .setPositiveButton("切换在线版",(d,w)->{offline=false;compose(id,parent);})
                .setNegativeButton("取消",null).show();return;
        }
        composeBoard=id;replyId=parent;draftKey="draft/"+id+"/"+parent;
        selection.clear();
        start("compose");
        header(parent!=0?"回复回忆":model?"建模投稿":wall?"分享照片":"写回忆",true);
        put(column,text(campus.title(id),17,GREEN,true),14);
        put(column,label(model?"照片仅提交给建模团队，不进入公开相册。":wall?"确认你有权分享，照片和说明将公开展示。":
            "内容将公开。请勿透露他人的真实姓名、正脸或联系方式。"),8);
        writing=put(column,field(model?"补充说明（选填）":wall?"照片背后的故事（选填）":"想起了什么？",model?3:6,2000),14);
        String key=draftKey;
        writing.setText(campus.prefs.getString(key,""));
        TextView counter=put(column,label(""),5);
        Consumer<String> update=s->{
            counter.setText("正文自动保存在本机   ·   "+s.length()+" / 2000");
            campus.prefs.edit().putString(key,s).apply();
        };
        update.accept(writing.getText().toString());watch(writing,update);
        if(model)place=put(column,field("拍摄地点，如操场东侧",1,120),12);
        else signature=put(column,field("署名（留空为匿名）",1,20),12);
        if(!offline){
            previews=put(column,col(),12);
            put(column,button("＋  添加照片   ·   最多 "+(model?6:3)+" 张",GREEN,MINT,this::pickImages),6);
            if(wall||model){
                permission=put(column,new CheckBox(this),10);
                permission.setText(model?"同意将照片交给复原团队，仅用于建模":"确认有权公开展示这些照片");
                permission.setTextColor(INK);
            }
            put(column,label("为管理违规投稿，管理员可在投稿保留期间查看匿名编号、时间、加密保存的 IP 和网络地区。撤回后随投稿删除。"),14);
        }
        send=put(column,mainButton(offline?"保存草稿":model?"提交给建模团队":parent!=0?"发送回复":"发布",this::submit),18);
        put(column,button("清空草稿",MUTED,0,()->{
            if(!sending)new AlertDialog.Builder(this).setTitle("清空当前草稿和已选照片？")
                .setPositiveButton("清空",(d,w)->{writing.setText("");selection.clear();if(!offline)showSelection();})
                .setNegativeButton("取消",null).show();
        }),6);
    }
    private void closeEditor(){
        selection.clear();
        if(!board.isEmpty())thread(board,false);
        else root(tab);
    }
    private void pickImages(){
        if(sending)return;
        Intent pick=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("image/*").putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/jpeg","image/png","image/webp"})
            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        try{startActivityForResult(pick,99);}
        catch(ActivityNotFoundException ex){toast("没有可用的系统文件选择器");}
    }
    @Override protected void onActivityResult(int code,int result,Intent data){
        super.onActivityResult(code,result,data);
        if(code!=99||result!=RESULT_OK||data==null||!section.equals("compose"))return;
        ClipData clip=data.getClipData();
        int count=clip==null?1:clip.getItemCount(),limit=composeBoard.equals("photos")?6:3;
        if(count+selection.size()>limit){toast("最多选择 "+limit+" 张照片");return;}
        for(int i=0;i<count;i++){
            Uri uri=clip==null?data.getData():clip.getItemAt(i).getUri();
            if(uri==null||!"content".equals(uri.getScheme())||selection.contains(uri))continue;
            try{
                String type=getContentResolver().getType(uri);
                if(type!=null&&type.matches("image/(png|jpeg|webp)"))selection.add(uri);
                else toast("请选择 JPG、PNG 或 WebP 图片");
            }catch(RuntimeException ex){toast("无法读取所选图片");}
        }
        showSelection();
    }
    private void showSelection(){
        previews.removeAllViews();
        LinearLayout line=null;
        for(int i=0;i<selection.size();i++){
            if(i%3==0)line=put(previews,row(),7);
            Uri uri=selection.get(i);
            FrameLayout tile=add(line,new FrameLayout(this),0,86,0,4,1);
            ImageView image=new ImageView(this);image.setScaleType(ImageView.ScaleType.CENTER_CROP);
            image.setBackground(round(LINE,13));image.setClipToOutline(true);
            tile.addView(image,new FrameLayout.LayoutParams(F,F));
            tile.addView(tool("close","移除照片",WHITE,0x9909121b,()->{
                if(!sending){selection.remove(uri);showSelection();}
            }),new FrameLayout.LayoutParams(dp(40),dp(40),Gravity.TOP|Gravity.END));
            run(()->campus.picture(uri,240),b->image.setImageBitmap((Bitmap)b),e->toast("无法预览所选照片"));
        }
    }
    private void submit(){
        if(sending)return;
        if(offline){toast("草稿已保存");closeEditor();return;}
        String id=composeBoard,content=writing.getText().toString().trim();
        boolean model=id.equals("photos"),wall=id.equals("wall");
        if((model||wall)&&selection.isEmpty()){toast("请先添加照片");return;}
        if((model||wall)&&!permission.isChecked()){toast("请确认照片的用途");return;}
        if(content.isEmpty()&&selection.isEmpty()){toast("请写下回忆或添加照片");return;}
        String location=model?place.getText().toString().trim():"";
        if(model&&location.isEmpty()){toast("请填写照片的拍摄地点");return;}
        String name=model?"":signature.getText().toString().trim();
        ArrayList<Uri> photos=new ArrayList<>(selection);
        long parent=replyId;
        sending=true;send.setEnabled(false);writing.setEnabled(false);
        CharSequence label=send.getText();send.setText("提交中…");
        run(()->{
            JSONArray files=new JSONArray();
            for(Uri uri:photos)files.put(new JSONObject().put("location",location)
                .put("data",campus.jpeg(uri,photos.size(),model)));
            JSONObject payload=new JSONObject().put("board",id).put("content",content).put("signature",name)
                .put("auditNotice","submission").put("permission",model).put("publicWall",wall).put("photos",files);
            if(parent!=0)payload.put("parent",parent);
            return ((JSONObject)campus.call("notes","POST",payload)).getLong("id");
        },ok->{
            sending=false;counts=null;selection.clear();campus.prefs.edit().remove(draftKey).apply();
            toast(model?"已提交给建模团队":"发布成功");
            if(wall){root(4);return;}
            tab=model?4:id.startsWith("c")?3:1;
            if(tab==3)year=id.length()<4?2026:Integer.parseInt(id.substring(1,5));
            thread(id,!model&&parent==0);
        },e->{
            sending=false;send.setEnabled(true);send.setText(label);writing.setEnabled(true);
            toast(e instanceof Campus.Message?e.getMessage():"未能确认提交结果，请先刷新查看。正文已保存。");
        });
    }
    private void music(){
        start("music");header("校园点歌台",true);
        TextView status=put(column,label(playing.isEmpty()?"选一首歌，边听边看回忆。":"正在播放 · "+playing),16);
        if(player!=null)put(column,button("停止播放",GREEN,MINT,()->{stopMusic();music();}),10);
        LinearLayout list=put(column,col(),12);
        Runnable local=()->{
            String[] names={"天井的风","雨落马场道","放学以后"},ids={"courtyard","rain","afterbell"};
            for(int i=0;i<3;i++)track(list,ids[i],names[i],"校园轻音乐");
        };
        if(offline)local.run();
        else run(()->campus.get("playlist"),result->{
            if(!(result instanceof JSONArray)){local.run();return;}
            JSONArray songs=(JSONArray)result;
            for(int i=0;i<songs.length();i++){
                JSONObject s=songs.optJSONObject(i);
                if(s!=null)track(list,s.optString("id"),s.optString("title"),s.optString("artist"));
            }
            if(list.getChildCount()==0)status.setText("歌单中还没有歌曲");
        },e->local.run());
    }
    private void track(LinearLayout list,String id,String title,String artist){
        put(list,cell(title.equals(playing)?"pause":"play",title,artist,GREEN,()->{
            if(title.equals(playing)){stopMusic();music();return;}
            stopMusic();
            MediaPlayer p=new MediaPlayer();player=p;playing=title;
            try{
                if(id.matches("[0-9]{1,20}"))p.setDataSource("https://music.163.com/song/media/outer/url?id="+id+".mp3");
                else if(id.matches("courtyard|afterbell|rain")){
                    try(AssetFileDescriptor fd=getAssets().openFd(id+".mp3")){
                        p.setDataSource(fd.getFileDescriptor(),fd.getStartOffset(),fd.getLength());
                    }
                }else throw new IOException();
                p.setOnPreparedListener(mp->{if(player==mp)mp.start();});
                p.setOnCompletionListener(mp->{if(player==mp){stopMusic();if(section.equals("music"))music();}});
                p.setOnErrorListener((mp,x,y)->{if(player==mp){stopMusic();toast("暂时无法播放");if(section.equals("music"))music();}return true;});
                p.prepareAsync();music();
            }catch(Exception e){stopMusic();toast("暂时无法播放");}
        }),9);
    }
    private void stopMusic(){
        if(player!=null){player.release();player=null;}playing="";
    }
    @Override protected void onStop(){super.onStop();if(!isChangingConfigurations())stopMusic();}
    @Override protected void onDestroy(){
        screen++;work.shutdownNow();pictures.shutdownNow();stopMusic();images.evictAll();super.onDestroy();
    }
}
