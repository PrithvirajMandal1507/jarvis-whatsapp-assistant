package com.prithviraj.jarvis;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.Locale;

public class MainActivity extends BridgeActivity {
    private SpeechRecognizer speechRecognizer;
    private TextToSpeech tts;
    private static WebView webViewRef;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Runtime permissions popup (Mic + Notifications)
        requestJarvisPermissions();

        webViewRef = getBridge().getWebView();
        webViewRef.addJavascriptInterface(new JarvisNativeBridge(), "JarvisNative");

        // Init offline TTS
        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                tts.setLanguage(new Locale("hi", "IN"));
            }
        });

        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String utteranceId) {}
            @Override public void onDone(String utteranceId) {
                runOnUiThread(() -> {
                    if (webViewRef != null) {
                        webViewRef.evaluateJavascript("if(window.onSpeakComplete) onSpeakComplete();", null);
                    }
                });
            }
            @Override public void onError(String utteranceId) {
                onDone(utteranceId);
            }
        });
    }

    private void requestJarvisPermissions() {
        ArrayList<String> needed = new ArrayList<>();
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (Build.VERSION.SDK_INT >= 33 &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), 101);
        }
    }

    public static void notifyWebFromWhatsApp(String sender, String text) {
        if (webViewRef == null) return;
        String safeSender = sender.replace("'", "\\'");
        String safeText = text.replace("'", "\\'").replace("\n", " ");
        webViewRef.post(() -> webViewRef.evaluateJavascript(
            "if(window.onWhatsAppMessage) window.onWhatsAppMessage('" + safeSender + "','" + safeText + "');", null
        ));
    }

    public class JarvisNativeBridge {
        @JavascriptInterface
        public void startListening() {
            runOnUiThread(() -> {
                if (ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                    requestJarvisPermissions();
                    return;
                }
                if (speechRecognizer != null) {
                    speechRecognizer.destroy();
                }
                speechRecognizer = SpeechRecognizer.createSpeechRecognizer(MainActivity.this);
                speechRecognizer.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) {}
                    @Override public void onBeginningOfSpeech() {}
                    @Override public void onRmsChanged(float rmsdB) {}
                    @Override public void onBufferReceived(byte[] buffer) {}
                    @Override public void onEndOfSpeech() {}
                    @Override public void onError(int error) {}
                    @Override public void onPartialResults(Bundle partialResults) {}
                    @Override public void onEvent(int eventType, Bundle params) {}
                    @Override
                    public void onResults(Bundle results) {
                        ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        if (matches != null && !matches.isEmpty()) {
                            String heard = matches.get(0).replace("'", "\\'");
                            webViewRef.evaluateJavascript(
                                "if(window.onUserSpeech) window.onUserSpeech('" + heard + "'); else { document.getElementById('liveTranscript').textContent = '\"' + '" + heard + "' + '\"'; }",
                                null
                            );
                        }
                    }
                });

                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "hi-IN");
                speechRecognizer.startListening(intent);
            });
        }

        @JavascriptInterface
        public void speakOffline(String text, String voiceName, float pitch, float rate) {
            runOnUiThread(() -> {
                if (tts == null) return;
                tts.setPitch(pitch);
                tts.setSpeechRate(rate);
                if (voiceName != null && !voiceName.isEmpty()) {
                    for (Voice v : tts.getVoices()) {
                        if (v.getName().equalsIgnoreCase(voiceName)) {
                            tts.setVoice(v);
                            break;
                        }
                    }
                }
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "jarvis_tts");
            });
        }

        @JavascriptInterface
        public void sendWhatsAppReply(String chatName, String messageText) {
            WhatsAppListenerService.sendReply(chatName, messageText);
        }

        @JavascriptInterface
        public void syncConfig(String jsonConfig) {
            getSharedPreferences("jarvis_prefs", MODE_PRIVATE)
                .edit().putString("config", jsonConfig).apply();
        }
    }

    @Override
    public void onDestroy() {
        if (speechRecognizer != null) speechRecognizer.destroy();
        if (tts != null) tts.shutdown();
        super.onDestroy();
    }
}