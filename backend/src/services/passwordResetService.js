import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import { prisma } from "../config/prisma.js";
import { sendPasswordResetEmail } from "../config/mailer.js";
import { ApiError } from "../utils/ApiError.js";
import { normalizeEmail } from "../utils/normalizeEmail.js";
import { hashToken } from "../utils/tokens.js";

const PASSWORD_HASH_COST = 12;
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;

function invalidResetToken() {
  return new ApiError(400, "INVALID_RESET_TOKEN", "The password reset link is invalid or expired.");
}

export async function requestPasswordReset(inputEmail) {
  const email = normalizeEmail(inputEmail);
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, deletedAt: true }
  });

  if (!user || user.deletedAt) return;

  const token = randomBytes(32).toString("base64url");
  const now = new Date();

  await prisma.$transaction(async (transaction) => {
    // Only the latest reset link remains usable for an account.
    await transaction.passwordReset.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now }
    });

    await transaction.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + RESET_TOKEN_TTL_MS)
      }
    });
  });

  try {
    await sendPasswordResetEmail({ to: email, token });
  } catch (error) {
    // Keep the public response identical for known and unknown email addresses.
    console.error("Password reset email delivery failed.", error?.code ?? "UNKNOWN_EMAIL_ERROR");
  }
}

export async function resetPassword({ token, password }) {
  const reset = await prisma.passwordReset.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      usedAt: true,
      user: { select: { deletedAt: true } }
    }
  });

  const checkedAt = new Date();
  if (
    !reset ||
    reset.usedAt ||
    reset.expiresAt <= checkedAt ||
    reset.user.deletedAt
  ) {
    throw invalidResetToken();
  }

  const passwordHash = await bcrypt.hash(password, PASSWORD_HASH_COST);
  const usedAt = new Date();

  await prisma.$transaction(async (transaction) => {
    // Conditional consumption makes simultaneous submissions single-use.
    const consumed = await transaction.passwordReset.updateMany({
      where: {
        id: reset.id,
        usedAt: null,
        expiresAt: { gt: usedAt }
      },
      data: { usedAt }
    });

    if (consumed.count !== 1) throw invalidResetToken();

    const user = await transaction.user.findUnique({
      where: { id: reset.userId },
      select: { deletedAt: true }
    });
    if (!user || user.deletedAt) throw invalidResetToken();

    await transaction.user.update({
      where: { id: reset.userId },
      data: { passwordHash }
    });

    // A password change ends every existing login session for that account.
    await transaction.refreshToken.updateMany({
      where: { userId: reset.userId, revokedAt: null },
      data: { revokedAt: usedAt }
    });

    await transaction.passwordReset.updateMany({
      where: { userId: reset.userId, usedAt: null },
      data: { usedAt }
    });
  });
}
