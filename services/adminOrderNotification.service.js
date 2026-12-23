const AdminNotification = require("../models/adminNotification.model");
const Product = require("../models/product.model");
const { getIo } = require("../config/socket");
const { sendTelegramMessage } = require("../utils/telegram");

/**
 * Persists an admin notification and emits a real-time event to connected admins.
 */
async function notifyAdminNewOrder(order) {
  const title = "طلب جديد";
  const body = `تم إنشاء طلب جديد برقم ${order._id} بقيمة ${order.finalPrice}.`;

  const customerName = order.guestDetails?.fullName || (order.user ? "عميل مسجل" : "غير محدد");
  const items = Array.isArray(order.items) ? order.items : [];
  const itemCount = items.reduce((total, item) => total + item.quantity, 0);
  const products = await Product.find({
    _id: { $in: items.map((item) => item.product) },
  }).select("name");
  const productNames = new Map(
    products.map((product) => [product._id.toString(), product.name]),
  );
  const itemLines = items.map((item) => {
    const productId = item.product?._id || item.product;
    const productName = productNames.get(productId?.toString()) || "منتج غير معروف";
    return `• ${productName} × ${item.quantity}`;
  });
  const address = order.addresses?.[0];
  const message = [
    "🛍️ طلب جديد",
    `رقم الطلب: ${order._id}`,
    `العميل: ${customerName}`,
    `الهاتف: ${order.phone}`,
    `عدد المنتجات: ${itemCount}`,
    "المنتجات:",
    ...itemLines,
    `الإجمالي: ${order.finalPrice ?? order.totalPrice}`,
    `طريقة الاستلام: ${order.deliveryMethod}`,
    address ? `العنوان: ${address.label} - ${address.street}` : null,
    order.note ? `ملاحظات: ${order.note}` : null,
  ].filter(Boolean).join("\n");

  try {
    console.log("[Telegram] Starting notification");
    console.log("[Telegram] Order ID:", String(order._id));

    const result = await sendTelegramMessage(message);

    console.log("[Telegram] Success:", result.ok);
    console.log("[Telegram] Message ID:", result.result?.message_id);
  } catch (err) {
    console.error("[Telegram] Failed:", err.message || err);
  }

  const notification = await AdminNotification.create({
    type: "new_order",
    order: order._id,
    title,
    body,
    read: false,
  });

  const io = getIo();
  if (io) {
    io.to("admin").emit("admin_notification", {
      type: "new_order",
      notification: notification.toObject(),
      orderId: order._id.toString(),
    });
  }

  return notification;
}

module.exports = { notifyAdminNewOrder };
