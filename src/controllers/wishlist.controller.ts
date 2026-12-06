import type { Request, Response } from 'express';
import { getAuthUser } from '../middlewares/auth.js';
import { productIdParamSchema } from '../schemas/products.schema.js';
import { addWishlistItemSchema } from '../schemas/wishlist.schema.js';
import {
  addWishlistItem,
  listWishlist,
  removeWishlistItem,
} from '../services/wishlist.service.js';
import { paginationQuerySchema } from '../utils/pagination.js';
import { parseInput } from '../utils/validation.js';

export async function list(req: Request, res: Response): Promise<void> {
  const query = parseInput(paginationQuerySchema, req.query);
  const data = await listWishlist(getAuthUser(req).id, query);

  res.json(data);
}

export async function addItem(req: Request, res: Response): Promise<void> {
  const input = parseInput(addWishlistItemSchema, req.body);
  const { item, created } = await addWishlistItem(getAuthUser(req).id, input.productId);

  res.status(created ? 201 : 200).json({ data: item });
}

export async function removeItem(req: Request, res: Response): Promise<void> {
  const productId = parseInput(productIdParamSchema, req.params.productId);

  await removeWishlistItem(getAuthUser(req).id, productId);
  res.status(204).end();
}
