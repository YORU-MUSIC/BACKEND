import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
dotenv.config();

const transporter = nodemailer.createTransport({
  host: process.env.MAIL_HOST,
  port: Number(process.env.MAIL_PORT),
  secure: false,
  auth: { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS }
});

export async function sendResetCode(email, code, username) {
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: email,
    subject: 'Yoru Music · Código de recuperación',
    html: `
      <div style="background:#101014;color:#f5f2fa;padding:32px;font-family:sans-serif;border-radius:16px">
        <h2 style="color:#bd9cff">YORU ♪ Music</h2>
        <p>Hola <strong>${username}</strong>,</p>
        <p>Tu código para restablecer la contraseña es:</p>
        <p style="font-size:32px;letter-spacing:8px;color:#bd9cff;font-weight:800">${code}</p>
        <p style="color:#9994a6">Expira en 15 minutos. Si no fuiste tú, ignora este correo.</p>
      </div>
    `
  });
}