import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../config/database.js';
import { products, sellers, wishlistItems, type SellerRole } from '../db/schema.js';
import { AppError } from '../utils/httpError.js';
import {
  paginate,
  paginationOffset,
  type PaginationMeta,
  type PaginationQuery,
} from '../utils/pagination.js';

export interface WishlistItemView {
  id: number;
  productId: number;
  addedAt: string;
  product: {
    id: number;
    slug: string;
    name: string;
    price: number;
    image: string | null;
    seller: {
      id: number;
      label: string;
      role: SellerRole;
    };
  };
}

const wishlistSelection = {
  id: wishlistItems.id,
  createdAt: wishlistItems.createdAt,
  productId: products.id,
  productSlug: products.slug,
  productName: products.name,
  productPrice: products.price,
  productImage: products.image,
  sellerId: sellers.id,
  sellerName: sellers.name,
  sellerRole: sellers.role,
};

type WishlistRow = {
  id: number;
  createdAt: Date;
  productId: number;
  productSlug: string;
  productName: string;
  productPrice: number;
  productImage: string | null;
  sellerId: number;
  sellerName: string;
  sellerRole: SellerRole;
};

function toView(row: WishlistRow): WishlistItemView {
  return {
    id: row.id,
    productId: row.productId,
    addedAt: row.createdAt.toISOString(),
    product: {
      id: row.productId,
      slug: row.productSlug,
      name: row.productName,
      price: row.productPrice,
      image: row.productImage,
      seller: {
        id: row.sellerId,
        label: row.sellerName,
        role: row.sellerRole,
      },
    },
  };
}

export async function listWishlist(
  userId: number,
  query: PaginationQuery,
): Promise<{ data: WishlistItemView[]; meta: PaginationMeta }> {
  const where = and(eq(wishlistItems.userId, userId), eq(products.status, 'Aktif'));

  const [rows, countRows] = await Promise.all([
    db
      .select(wishlistSelection)
      .from(wishlistItems)
      .innerJoin(products, eq(wishlistItems.productId, products.id))
      .innerJoin(sellers, eq(products.sellerId, sellers.id))
      .where(where)
      .orderBy(desc(wishlistItems.createdAt), desc(wishlistItems.id))
      .limit(query.perPage)
      .offset(paginationOffset(query)),
    db
      .select({ total: sql<number>`count(*)`.mapWith(Number) })
      .from(wishlistItems)
      .innerJoin(products, eq(wishlistItems.productId, products.id))
      .where(where),
  ]);

  return paginate(rows.map(toView), countRows[0]?.total ?? 0, query);
}

export async function addWishlistItem(
  userId: number,
  productId: number,
): Promise<{ item: WishlistItemView; created: boolean }> {
  const [product] = await db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.id, productId), eq(products.status, 'Aktif')))
    .limit(1);

  if (!product) {
    throw new AppError(404, 'Produk tidak ditemukan');
  }

  const inserted = await db
    .insert(wishlistItems)
    .values({ userId, productId })
    .onConflictDoNothing({ target: [wishlistItems.userId, wishlistItems.productId] })
    .returning({ id: wishlistItems.id });

  const [row] = await db
    .select(wishlistSelection)
    .from(wishlistItems)
    .innerJoin(products, eq(wishlistItems.productId, products.id))
    .innerJoin(sellers, eq(products.sellerId, sellers.id))
    .where(and(eq(wishlistItems.userId, userId), eq(wishlistItems.productId, productId)))
    .limit(1);

  if (!row) {
    throw new AppError(404, 'Produk tidak ditemukan');
  }

  return { item: toView(row), created: inserted.length > 0 };
}

export async function removeWishlistItem(userId: number, productId: number): Promise<void> {
  const deleted = await db
    .delete(wishlistItems)
    .where(and(eq(wishlistItems.userId, userId), eq(wishlistItems.productId, productId)))
    .returning({ id: wishlistItems.id });

  if (deleted.length === 0) {
    throw new AppError(404, 'Item wishlist tidak ditemukan');
  }
}
