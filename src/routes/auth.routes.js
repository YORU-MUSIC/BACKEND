import { Router } from 'express';
import {
  register, login, forgotPassword, verifyCode, resetPassword, me
} from '../controllers/auth.controller.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

authRouter.post('/register', register);
authRouter.post('/login', login);
authRouter.post('/forgot-password', forgotPassword);
authRouter.post('/verify-code', verifyCode);
authRouter.post('/reset-password', resetPassword);
authRouter.get('/me', requireAuth, me);