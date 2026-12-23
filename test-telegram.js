
require("dotenv").config();

const { sendTelegramMessage } = require("./utils/telegram");

async function testTelegram() {
  try {
    const result = await sendTelegramMessage(
      "✅ اختبار ناجح!\nإشعارات متجر Blue Berry تعمل على Telegram."
    );

    console.log("تم إرسال الرسالة بنجاح!");
    console.log(result);
  } catch (error) {
    console.error("فشل إرسال الرسالة:");
    console.error(error);
  }
}

testTelegram();
