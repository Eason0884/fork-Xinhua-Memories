package io.github.foamfish01.project99;

import static org.junit.Assert.*;
import android.app.*;
import android.content.*;
import android.view.*;
import android.widget.*;
import android.graphics.*;
import android.os.Looper;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.*;
import org.robolectric.android.controller.ActivityController;
import java.io.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=34,qualifiers="zh-rCN-w390dp-h844dp-normal-long-port-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class NativeTest {
  MainActivity a;
  View find(View v,String name) {
    if(name.contentEquals(v.getContentDescription()==null?"":v.getContentDescription())||
       v instanceof TextView&&name.contentEquals(((TextView)v).getText()))return v;
    if(v instanceof ViewGroup)for(int i=0;i<((ViewGroup)v).getChildCount();i++){
      View r=find(((ViewGroup)v).getChildAt(i),name); if(r!=null)return r;
    }
    return null;
  }
  View get(String name) {
    View v=find(a.getWindow().getDecorView(),name);
    assertNotNull(name,v);return v;
  }
  void press(String name) {
    View v=get(name);
    while(v!=null&&!v.isClickable())v=(View)v.getParent();
    assertNotNull("button "+name,v);
    v.performClick();
    Shadows.shadowOf(Looper.getMainLooper()).idle();
  }
  void snap(String name) throws Exception {
    Shadows.shadowOf(Looper.getMainLooper()).idleFor(500,java.util.concurrent.TimeUnit.MILLISECONDS);
    View v=a.getWindow().getDecorView();
    int w=name.equals("small")?640:780,h=name.equals("small")?1280:1688;
    v.measure(View.MeasureSpec.makeMeasureSpec(w,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(h,View.MeasureSpec.EXACTLY));
    v.layout(0,0,w,h);
    Bitmap b=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
    v.draw(new Canvas(b));
    try(FileOutputStream f=new FileOutputStream(name+".png")) {b.compress(Bitmap.CompressFormat.PNG,100,f);}
    b.recycle();
  }
  @Test @Config(qualifiers="zh-rCN-w320dp-h640dp-normal-long-port-xhdpi") public void smallScreen() throws Exception {
    try(ActivityController<MainActivity> controller=Robolectric.buildActivity(MainActivity.class).setup()){
      a=controller.get();press("设置");press("离线回忆录");press("首页");
      snap("small");
      assertEquals(5,a.nav.getChildCount());
      assertTrue(a.nav.getRight()<=640);
      int w=a.nav.getWidth(),h=a.nav.getHeight();
      for(int i=0;i<=6;i++){
         long t=android.os.SystemClock.uptimeMillis();
         MotionEvent event=MotionEvent.obtain(t,t,i==0?0:i==6?1:2,w*(.1f+i*.1f),h*.5f,0);
         a.nav.dispatchTouchEvent(event);
         event.recycle();
      }
      get("2027 届");
      press("发布");
      Dialog dialog=org.robolectric.shadows.ShadowDialog.getLatestDialog();
      assertTrue(dialog.isShowing());
      assertNotNull(find(dialog.getWindow().getDecorView(),"公开照片墙"));
      dialog.dismiss();
    }
  }
  @Test public void screenFlow() throws Exception {
    try(ActivityController<MainActivity> controller=Robolectric.buildActivity(MainActivity.class).setup()){
      a=controller.get();
      assertEquals(5,a.nav.getChildCount());
      assertNotNull(get("Project99"));
      snap("home");
      int[] pos=new int[2];a.nav.getLocationOnScreen(pos);assertTrue("nav location "+pos[1],pos[1]>1200);
      press("设置");press("离线回忆录");
      assertNotNull(get("那些集体活动中的事"));
      snap("topics");
      press("班级");press("2028 届");snap("classes");press("1 班");
      assertNotNull(get("2028 届 1 班"));press("发布");get("保存草稿");
      snap("editor");
      a.onBackPressed();a.onBackPressed();get("13 班");
      press("首页");press("校园点歌台");get("天井的风");a.onBackPressed();get("相册");
      assertEquals(44,a.campus.archived("t6").length());
      assertEquals("c202713",Campus.room(2027,13));assertEquals("c202801",Campus.room(2028,1));
      assertEquals("c13",Campus.room(2026,13));
    }
  }
}
