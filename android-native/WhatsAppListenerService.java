package com.prithviraj.jarvis;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Intent;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.HashMap;
import java.util.Map;

public class WhatsAppListenerService extends NotificationListenerService {
    private static final Map<String, Notification.Action> replyActions = new HashMap<>();

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (!"com.whatsapp".equals(sbn.getPackageName())) return;

        Notification notification = sbn.getNotification();
        Bundle extras = notification.extras;
        if (extras == null) return;

        String sender = extras.getString(Notification.EXTRA_TITLE, "Unknown");
        CharSequence textSeq = extras.getCharSequence(Notification.EXTRA_TEXT);
        if (textSeq == null) return;
        String text = textSeq.toString();

        // Save RemoteInput action for hands-free reply
        if (notification.actions != null) {
            for (Notification.Action action : notification.actions) {
                if (action.getRemoteInputs() != null && action.getRemoteInputs().length > 0) {
                    replyActions.put(sender, action);
                    break;
                }
            }
        }

        MainActivity.notifyWebFromWhatsApp(sender, text);
    }

    public static void sendReply(String chatName, String messageText) {
        Notification.Action action = replyActions.get(chatName);
        if (action == null) return;
        RemoteInput[] remoteInputs = action.getRemoteInputs();
        if (remoteInputs == null || remoteInputs.length == 0) return;

        Intent intent = new Intent();
        Bundle bundle = new Bundle();
        bundle.putCharSequence(remoteInputs[0].getResultKey(), messageText);
        RemoteInput.addResultsToIntent(remoteInputs, intent, bundle);

        try {
            action.actionIntent.send(null, 0, intent);
        } catch (PendingIntent.CanceledException ignored) {}
    }
}