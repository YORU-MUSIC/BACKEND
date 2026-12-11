import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { pool } from '../config/db.js';
import { sendResetCode } from '../utils/mailer.js';
dotenv.config();

const sign = (user) =>
  jwt.sign(
    { id: user.id, username: user.username, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES }
  );

const publicUser = (u) => ({
  id: u.id, username: u.username, email: u.email, avatar_url: u.avatar_url
});

// ---------- REGISTER ----------
export async function register(req, res) {
  try {
    const { username, email, password } = req.body;
    if (!username || !email || !password)
      return res.status(400).json({ error: 'Todos los campos son obligatorios' });
    if (password.length < 6)
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return res.status(400).json({ error: 'Email inválido' });

    const [exists] = await pool.query(
      'SELECT id FROM users WHERE email = ? OR username = ?',
      [email, username]
    );
    if (exists.length)
      return res.status(409).json({ error: 'Usuario o email ya registrado' });

    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
      [username, email, hash]
    );

    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [result.insertId]);
    const user = rows[0];

    res.status(201).json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error en el servidor' });
  }
}

// ---------- LOGIN ----------
export async function login(req, res) {
  try {
    const { email, password } = req.body;
    if (!email || !password)
      return res.status(400).json({ error: 'Email y contraseña requeridos' });

    const [rows] = await pool.query(
      'SELECT * FROM users WHERE email = ? OR username = ?',
      [email, email]
    );
    if (!rows.length)
      return res.status(401).json({ error: 'Credenciales incorrectas' });

    const user = rows[0];
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Credenciales incorrectas' });

    res.json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error en el servidor' });
  }
}

// ---------- FORGOT PASSWORD (envío de código) ----------
export async function forgotPassword(req, res) {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email requerido' });

    const [rows] = await pool.query(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );
    if (!rows.length)
      return res.status(404).json({ error: 'No existe una cuenta con ese email' });

    const user = rows[0];
    const code = String(Math.floor(100000 + Math.random() * 900000));

    await pool.query(
      'INSERT INTO password_resets (user_id, code, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 15 MINUTE))',
      [user.id, code]
    );

    await sendResetCode(email, code, user.username);

    res.json({ message: 'Código enviado al correo' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'No se pudo enviar el código' });
  }
}

// ---------- VERIFY CODE ----------
export async function verifyCode(req, res) {
  try {
    const { email, code } = req.body;
    if (!email || !code)
      return res.status(400).json({ error: 'Email y código requeridos' });

    const [rows] = await pool.query(
      `SELECT pr.id FROM password_resets pr
       JOIN users u ON u.id = pr.user_id
       WHERE u.email = ? AND pr.code = ? AND pr.used = 0 AND pr.expires_at > NOW()
       ORDER BY pr.id DESC LIMIT 1`,
      [email, code]
    );
    if (!rows.length)
      return res.status(400).json({ error: 'Código inválido o expirado' });

    res.json({ valid: true, resetId: rows[0].id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al verificar código' });
  }
}

// ---------- RESET PASSWORD ----------
export async function resetPassword(req, res) {
  try {
    const { email, code, newPassword } = req.body;
    if (!email || !code || !newPassword)
      return res.status(400).json({ error: 'Datos incompletos' });
    if (newPassword.length < 6)
      return res.status(400).json({ error: 'La contraseña debe tener al menos 6 caracteres' });

    const [rows] = await pool.query(
      `SELECT pr.id, pr.user_id FROM password_resets pr
       JOIN users u ON u.id = pr.user_id
       WHERE u.email = ? AND pr.code = ? AND pr.used = 0 AND pr.expires_at > NOW()
       ORDER BY pr.id DESC LIMIT 1`,
      [email, code]
    );
    if (!rows.length)
      return res.status(400).json({ error: 'Código inválido o expirado' });

    const hash = await bcrypt.hash(newPassword, 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, rows[0].user_id]);
    await pool.query('UPDATE password_resets SET used = 1 WHERE id = ?', [rows[0].id]);

    res.json({ message: 'Contraseña actualizada correctamente' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error al restablecer contraseña' });
  }
}

// ---------- ME ----------
export async function me(req, res) {
  const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.user.id]);
  if (!rows.length) return res.status(404).json({ error: 'Usuario no encontrado' });
  res.json({ user: publicUser(rows[0]) });
}