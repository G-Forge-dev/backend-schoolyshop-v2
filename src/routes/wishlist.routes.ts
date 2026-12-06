import { Router } from 'express';
import { addItem, list, removeItem } from '../controllers/wishlist.controller.js';
import { requireAuth } from '../middlewares/auth.js';

export const wishlistRouter = Router();

wishlistRouter.use(requireAuth);
wishlistRouter.get('/', list);
wishlistRouter.post('/', addItem);
wishlistRouter.post('/items', addItem);
wishlistRouter.delete('/:productId', removeItem);
wishlistRouter.delete('/items/:productId', removeItem);
