package com.cma.livedraw;
import android.app.Activity;
import android.content.Intent;
import android.media.MediaPlayer;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.*;
import android.widget.*;
import java.io.*;

public class MainActivity extends Activity {
  static { System.loadLibrary("node"); System.loadLibrary("bridge"); }
  static native void startNode(String script, String user);
  static boolean started;
  MediaPlayer music;
  TextToSpeech tts;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().addFlags(128); // keep screen on
    tts = new TextToSpeech(this, status -> {
      if (tts != null) tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
        public void onStart(String id) { volume(.1f); }
        public void onDone(String id) { volume(.5f); }
        public void onError(String id) { volume(.5f); }
      });
    });
    LinearLayout box = new LinearLayout(this);
    box.setOrientation(1);
    box.setPadding(60, 200, 60, 60);
    EditText name = new EditText(this);
    name.setHint("TikTok username");
    name.setSingleLine();
    name.setText(getPreferences(0).getString("user", ""));
    Button pick = new Button(this), go = new Button(this);
    pick.setText("Choose music");
    go.setText("Start");
    pick.setOnClickListener(v -> startActivityForResult(
        new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("audio/*"), 1));
    go.setOnClickListener(v -> start(name.getText().toString().replace("@", "").trim()));
    box.addView(name); box.addView(pick); box.addView(go);
    setContentView(box);
  }

  void volume(float v) { if (music != null) music.setVolume(v, v); }

  @Override protected void onActivityResult(int req, int res, Intent data) {
    if (res != RESULT_OK || data == null) return;
    if (music != null) music.release();
    music = MediaPlayer.create(this, data.getData());
    if (music == null) { Toast.makeText(this, "Cannot play that file", 1).show(); return; }
    music.setLooping(true);
    volume(.5f);
    Toast.makeText(this, "Music ready", 0).show();
  }

  void start(String user) {
    getPreferences(0).edit().putString("user", user).apply();
    if (music != null) music.start();
    WebView web = new WebView(this);
    web.getSettings().setJavaScriptEnabled(true);
    web.addJavascriptInterface(new Object() {
      @JavascriptInterface public void say(String words) { tts.speak(words, 0, null, "say"); }
    }, "Android");
    web.setWebViewClient(new WebViewClient() {
      @Override public void onReceivedError(WebView w, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame()) w.postDelayed(() -> w.loadUrl("http://127.0.0.1:3000"), 2000);
      }
    });
    setContentView(web);
    new Thread(() -> {
      try {
        File dir = new File(getFilesDir(), "nodejs");
        copy("nodejs", dir);
        if (!started) { started = true; startNode(new File(dir, "main.mjs").getPath(), user); }
      } catch (IOException e) { throw new RuntimeException(e); }
    }).start();
    web.postDelayed(() -> web.loadUrl("http://127.0.0.1:3000"), 4000);
  }

  void copy(String from, File to) throws IOException {
    String[] list = getAssets().list(from);
    if (list.length > 0) {
      to.mkdirs();
      for (String f : list) copy(from + "/" + f, new File(to, f));
      return;
    }
    try (InputStream in = getAssets().open(from); OutputStream out = new FileOutputStream(to)) {
      byte[] buf = new byte[65536];
      for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
    }
  }

  @Override protected void onDestroy() {
    if (music != null) music.release();
    if (tts != null) tts.shutdown();
    super.onDestroy();
  }
}
