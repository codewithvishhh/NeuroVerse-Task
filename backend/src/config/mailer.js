import nodemailer from "nodemailer";
import { env } from "./env.js";

let transportPromise;

async function createTransport() {
  if (env.SMTP_HOST) {
    return {
      transporter: nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASSWORD
        }
      }),
      isEthereal: false
    };
  }

  // Ethereal captures development mail for preview and never delivers it to real recipients.
  const account = await nodemailer.createTestAccount();
  return {
    transporter: nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: {
        user: account.user,
        pass: account.pass
      }
    }),
    isEthereal: true
  };
}

async function getTransport() {
  if (!transportPromise) {
    transportPromise = createTransport().catch((error) => {
      transportPromise = undefined;
      throw error;
    });
  }

  return transportPromise;
}

export async function sendPasswordResetEmail({ to, token }) {
  const { transporter, isEthereal } = await getTransport();
  const resetUrl = new URL("/reset-password", env.FRONTEND_ORIGINS[0]);
  resetUrl.searchParams.set("token", token);
  const resetLink = resetUrl.href.replaceAll("&", "&amp;");

  const info = await transporter.sendMail({
    from: env.MAIL_FROM ?? "NeuroVerse Accounts <no-reply@example.test>",
    to,
    subject: "Reset your NeuroVerse password",
    text: [
      "We received a request to reset the password for your NeuroVerse account.",
      `Use this link within 15 minutes: ${resetUrl.href}`,
      "If you did not request this, you can ignore this email."
    ].join("\n\n"),
    html: [
      "<p>We received a request to reset the password for your NeuroVerse account.</p>",
      `<p><a href="${resetLink}">Reset your password</a></p>`,
      "<p>This link expires in 15 minutes. If you did not request this, you can ignore this email.</p>"
    ].join("")
  });

  if (isEthereal) {
    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) console.info(`Ethereal password reset preview: ${previewUrl}`);
  }
}
