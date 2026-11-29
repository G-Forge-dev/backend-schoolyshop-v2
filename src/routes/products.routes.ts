import { Router } from 'express';
import { detail, list, related } from '../controllers/products.controller.js';
import { listByProduct as listProductReviews } from '../controllers/reviews.controller.js';

export const productsRouter = Router();

productsRouter.get('/', list);
productsRouter.get('/:id/related', related);
productsRouter.get('/:id/reviews', listProductReviews);
productsRouter.get('/:slug', detail);
