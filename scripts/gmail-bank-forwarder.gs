/**
 * ============================================================================
 * BankPulse Personal — Google Apps Script Email-to-Webhook Forwarder (24/7, 0đ)
 * ============================================================================
 * Hướng dẫn cài đặt nhanh (3 phút):
 * 1. Trong Gmail, tạo Filter:
 *    - From: mailalert@acb.com.vn
 *    - Tick: "Skip the Inbox (Archive it)" + "Apply the label: BankAlerts"
 *    (Nếu sau này thêm ngân hàng khác, chỉ cần sửa Filter thành:
 *     from:(mailalert@acb.com.vn OR tpbank@...))
 * 2. Mở https://script.google.com -> New Project -> Dán toàn bộ code này vào.
 * 3. Vào Project Settings (biểu tượng bánh răng) -> Script Properties -> Thêm 2 biến:
 *    - WEBHOOK_URL: https://<your-domain>.vercel.app/api/webhooks/email
 *    - EMAIL_WEBHOOK_SECRET: <chuỗi EMAIL_WEBHOOK_SECRET giống trong .env.local>
 * 4. Chạy thử hàm `setupLabelsAndTest()` 1 lần để cấp quyền Gmail & UrlFetchApp.
 * 5. Vào mục Triggers (biểu tượng đồng hồ) -> Add Trigger:
 *    - Function: forwardBankAlertEmails
 *    - Event source: Time-driven -> Minutes timer -> Every minute
 * ============================================================================
 */

var SOURCE_LABEL_NAME = "BankAlerts";
var SYNCED_LABEL_NAME = "BankAlerts/Synced";
var MAX_THREADS_PER_RUN = 20;

function forwardBankAlertEmails() {
  var props = PropertiesService.getScriptProperties();
  var webhookUrl = props.getProperty("WEBHOOK_URL");
  var webhookSecret = props.getProperty("EMAIL_WEBHOOK_SECRET");

  if (!webhookUrl || !webhookSecret) {
    throw new Error(
      "Thiếu Script Properties: Vui lòng khai báo WEBHOOK_URL và EMAIL_WEBHOOK_SECRET trong Project Settings."
    );
  }

  var sourceLabel = getOrCreateLabel_(SOURCE_LABEL_NAME);
  var syncedLabel = getOrCreateLabel_(SYNCED_LABEL_NAME);

  // Chỉ lấy các hội thoại có nhãn BankAlerts nhưng CHƯA gắn nhãn BankAlerts/Synced
  var query = 'label:"' + SOURCE_LABEL_NAME + '" -label:"' + SYNCED_LABEL_NAME + '"';
  var threads = GmailApp.search(query, 0, MAX_THREADS_PER_RUN);

  if (threads.length === 0) {
    return;
  }

  var syncedMsgIdsKey = "RECENT_SYNCED_MESSAGE_IDS";
  var syncedCacheJson = props.getProperty(syncedMsgIdsKey) || "[]";
  var syncedMsgIds = JSON.parse(syncedCacheJson);
  var syncedLookup = {};
  for (var k = 0; k < syncedMsgIds.length; k++) {
    syncedLookup[syncedMsgIds[k]] = true;
  }

  for (var i = 0; i < threads.length; i++) {
    var thread = threads[i];
    var messages = thread.getMessages();
    var allMessagesSucceeded = true;

    for (var j = 0; j < messages.length; j++) {
      var msg = messages[j];
      var msgId = msg.getId();

      if (syncedLookup[msgId]) {
        continue;
      }

      var payload = {
        messageId: msgId,
        from: msg.getFrom(),
        subject: msg.getSubject(),
        receivedAt: msg.getDate().toISOString(),
        textBody: msg.getPlainBody(),
        htmlBody: msg.getBody(),
      };

      try {
        var response = UrlFetchApp.fetch(webhookUrl, {
          method: "post",
          contentType: "application/json; charset=utf-8",
          headers: {
            "x-webhook-secret": webhookSecret,
          },
          payload: JSON.stringify(payload),
          muteHttpExceptions: true,
        });

        var statusCode = response.getResponseCode();
        if (statusCode >= 200 && statusCode < 300) {
          syncedLookup[msgId] = true;
          syncedMsgIds.push(msgId);
          Logger.log(
            "[OK] Đã đồng bộ email " + msgId + " -> " + response.getContentText()
          );
        } else {
          allMessagesSucceeded = false;
          Logger.log(
            "[ERROR] HTTP " +
              statusCode +
              " cho email " +
              msgId +
              ": " +
              response.getContentText()
          );
        }
      } catch (err) {
        allMessagesSucceeded = false;
        Logger.log("[EXCEPTION] Lỗi mạng khi gửi email " + msgId + ": " + err);
      }
    }

    // Chỉ khi toàn bộ message trong thread đều nhận HTTP 200 mới gắn nhãn Synced
    if (allMessagesSucceeded) {
      thread.addLabel(syncedLabel);
      thread.markRead();
    }
  }

  // Giữ tối đa 300 messageId gần nhất trong cache để phòng trường hợp 1 thread có nhiều mail nối tiếp
  if (syncedMsgIds.length > 300) {
    syncedMsgIds = syncedMsgIds.slice(syncedMsgIds.length - 300);
  }
  props.setProperty(syncedMsgIdsKey, JSON.stringify(syncedMsgIds));
  void sourceLabel;
}

function setupLabelsAndTest() {
  getOrCreateLabel_(SOURCE_LABEL_NAME);
  getOrCreateLabel_(SYNCED_LABEL_NAME);
  Logger.log("Đã khởi tạo nhãn Gmail: " + SOURCE_LABEL_NAME + " và " + SYNCED_LABEL_NAME);
  forwardBankAlertEmails();
}

function getOrCreateLabel_(labelName) {
  var label = GmailApp.getUserLabelByName(labelName);
  if (!label) {
    label = GmailApp.createLabel(labelName);
  }
  return label;
}
