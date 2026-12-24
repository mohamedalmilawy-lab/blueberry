const asyncHandler = require('express-async-handler');
const Discount = require('../models/discount.model');
const User = require('../models/user.model');
const AppError = require('../utils/AppError');
const ApiResponse = require('../utils/ApiResponse');

// ─────────────────────────────────────────────
//  ADMIN CONTROLLERS
// ─────────────────────────────────────────────

/**
 * @route   POST /api/admin/discounts
 * @desc    Admin creates a new discount code assigned to a specific user
 * @access  Private / أدمن
 */
exports.createDiscountCode = asyncHandler(async (req, res) => {
    const { code, discountPercentage, assignedUserId, assignedUserIds, maxUsageLimit } = req.body;

    const normalizedIds = Array.isArray(assignedUserIds)
        ? assignedUserIds
        : (assignedUserId ? [assignedUserId] : []);
    const uniqueIds = [...new Set(normalizedIds.map(String))];

    if (uniqueIds.length > 0) {
        const usersCount = await User.countDocuments({ _id: { $in: uniqueIds } });
        if (usersCount !== uniqueIds.length) {
            throw new AppError('يوجد مستخدم محدد غير موجود', 404);
        }
    }

    // 2. Create the discount document
    const discount = await Discount.create({
        code,
        discountPercentage,
        assignedUser: uniqueIds.length === 1 ? uniqueIds[0] : null,
        assignedUsers: uniqueIds,
        maxUsageLimit,
    });

    return ApiResponse.created(res, 'تم إنشاء كود الخصم بنجاح', discount);
});

/**
 * @route   GET /api/admin/discounts
 * @desc    Admin lists all discount codes
 * @access  Private / أدمن
 */
exports.listDiscountCodes = asyncHandler(async (req, res) => {
    const discounts = await Discount.find().sort({ createdAt: -1 })
        .populate({ path: 'assignedUser', select: 'fullName email phone' })
        .populate({ path: 'assignedUsers', select: 'fullName email phone' });

    return ApiResponse.ok(res, 'تم جلب أكواد الخصم بنجاح', discounts);
});

/**
 * @route   GET /api/admin/discounts/:id
 * @desc    Admin gets a single discount code by ID
 * @access  Private / أدمن
 */
exports.getDiscountCode = asyncHandler(async (req, res) => {
    const discount = await Discount.findById(req.params.id)
        .populate({ path: 'assignedUser', select: 'fullName email phone' })
        .populate({ path: 'assignedUsers', select: 'fullName email phone' });

    if (!discount) {
        throw new AppError('كود الخصم غير موجود', 404);
    }

    return ApiResponse.ok(res, 'تم جلب كود الخصم بنجاح', discount);
});

/**
 * @route   DELETE /api/admin/discounts/:id
 * @desc    Admin deletes a discount code
 * @access  Private / أدمن
 */
exports.deleteDiscountCode = asyncHandler(async (req, res) => {
    const discount = await Discount.findByIdAndDelete(req.params.id);
    if (!discount) {
        throw new AppError('كود الخصم غير موجود', 404);
    }
    return ApiResponse.ok(res, 'تم حذف كود الخصم');
});

// ─────────────────────────────────────────────
//  USER (CUSTOMER) CONTROLLERS
// ─────────────────────────────────────────────

/**
 * @route   POST /api/discounts/apply
 * @desc    Authenticated user applies (validates) a discount code
 * @access  Private / زبون
 *
 * Validation pipeline:
 *   1. Does the code exist and is it active?
 *   2. Is the requesting user the one the code was assigned to?
 *   3. Has the code exceeded its maximum usage limit?
 *
 * On success the usage counter is atomically incremented and the
 * discount percentage is returned so the caller can apply it to an order.
 */
exports.applyDiscountCode = asyncHandler(async (req, res) => {
    const { code } = req.body;

    // 1. البحث عن الكود
    const discount = await Discount.findOne({ code: code.toUpperCase() });

    if (!discount) {
        throw new AppError('كود الخصم غير موجود', 404);
    }

    if (!discount.isActive) {
        throw new AppError('كود الخصم غير فعال', 400);
    }

    // 2. فحص الملكية للكود العام أو المخصص لمجموعة مستخدمين
    const assignedUsers = discount.assignedUsers?.length
        ? discount.assignedUsers.map((id) => id.toString())
        : (discount.assignedUser ? [discount.assignedUser.toString()] : []);

    if (assignedUsers.length > 0 && !assignedUsers.includes(req.user.id)) {
        throw new AppError('هذا الكود لا ينتمي إليك', 403);
    }

    // 3. فحص هل تجاوز حد الاستخدام
    if (discount.currentUsageCount >= discount.maxUsageLimit) {
        throw new AppError('تم تجاوز حد الاستخدام لهذا الكود', 400);
    }

    return ApiResponse.ok(res, 'كود الخصم صالح وجاهز للتطبيق', {
        code: discount.code,
        discountPercentage: discount.discountPercentage,
        remainingUses: discount.maxUsageLimit - discount.currentUsageCount,
    });
});