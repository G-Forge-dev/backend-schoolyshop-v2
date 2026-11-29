import bcrypt from 'bcrypt';
import { and, eq, inArray } from 'drizzle-orm';
import { closeDatabase, db } from '../config/database.js';
import {
  addresses,
  orderItems,
  orders,
  payments,
  products,
  returnItems,
  returns,
  reviews,
  sellers,
  shipments,
  trackingEvents,
  users,
  variants,
  type OrderStatus,
  type SellerRole,
} from './schema.js';

const DEMO_EMAIL = 'demo@schoolyshop.test';
const DEMO_PASSWORD = 'Schoolyshop123!';
const DEMO_PHONE = '081234567890';
const SHIPPING_COST = 15000;
const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = Date.now();
const daysAgo = (days: number) => new Date(NOW - days * DAY_MS);

interface DemoItem {
  slug: string;
  size: string;
  qty: number;
}

interface DemoOrder {
  marker: string;
  status: OrderStatus;
  createdAt: Date;
  verifiedAt: Date | null;
  items: DemoItem[];
  shipment?: {
    status: 'Dikirim' | 'Selesai';
    shippedAt: Date;
    deliveredAt: Date | null;
  };
  returnRequest?: {
    createdAt: Date;
    reason: string;
  };
  reviews?: Array<{
    slug: string;
    rating: number;
    comment: string;
    createdAt: Date;
  }>;
}

const DEMO_ORDERS: DemoOrder[] = [
  {
    marker: 'demo-history-verifikasi',
    status: 'Menunggu Verifikasi',
    createdAt: daysAgo(1),
    verifiedAt: null,
    items: [{ slug: 'seragam-batik-sekolah-resmi', size: 'M', qty: 1 }],
  },
  {
    marker: 'demo-history-diproses',
    status: 'Diproses',
    createdAt: daysAgo(3),
    verifiedAt: daysAgo(2),
    items: [{ slug: 'lampu-led-cnc-akrilik-meja-belajar', size: 'All Size', qty: 1 }],
  },
  {
    marker: 'demo-history-dikirim',
    status: 'Dikirim',
    createdAt: daysAgo(6),
    verifiedAt: daysAgo(5),
    items: [{ slug: 'buku-tulis-sekolah-berlogo-set-3', size: 'All Size', qty: 2 }],
    shipment: {
      status: 'Dikirim',
      shippedAt: daysAgo(4),
      deliveredAt: null,
    },
  },
  {
    marker: 'demo-history-pengembalian',
    status: 'Dalam Pengembalian',
    createdAt: daysAgo(12),
    verifiedAt: daysAgo(11),
    items: [{ slug: 'tas-kanvas-sekolah-lukis-tangan-estetik', size: 'All Size', qty: 1 }],
    shipment: {
      status: 'Selesai',
      shippedAt: daysAgo(10),
      deliveredAt: daysAgo(8),
    },
    returnRequest: {
      createdAt: daysAgo(2),
      reason: 'Jahitan tas lepas saat pertama kali dipakai',
    },
  },
  {
    marker: 'demo-history-selesai',
    status: 'Selesai',
    createdAt: daysAgo(30),
    verifiedAt: daysAgo(29),
    items: [
      { slug: 'seragam-batik-sekolah-resmi', size: 'M', qty: 1 },
      { slug: 'lampu-led-cnc-akrilik-meja-belajar', size: 'All Size', qty: 1 },
      { slug: 'buku-tulis-sekolah-berlogo-set-3', size: 'All Size', qty: 2 },
      { slug: 'tas-kanvas-sekolah-lukis-tangan-estetik', size: 'All Size', qty: 1 },
      { slug: 'kaos-olahraga-sekolah-dry-fit', size: 'L', qty: 1 },
    ],
    shipment: {
      status: 'Selesai',
      shippedAt: daysAgo(27),
      deliveredAt: daysAgo(25),
    },
    reviews: [
      {
        slug: 'seragam-batik-sekolah-resmi',
        rating: 5,
        comment: 'Bahan adem dan jahitannya rapi. Ukuran M pas untuk anak kelas 8.',
        createdAt: daysAgo(24),
      },
      {
        slug: 'lampu-led-cnc-akrilik-meja-belajar',
        rating: 4,
        comment: 'Cahayanya nyaman untuk belajar, kabelnya agak pendek.',
        createdAt: daysAgo(24),
      },
      {
        slug: 'buku-tulis-sekolah-berlogo-set-3',
        rating: 5,
        comment: 'Kertasnya tebal dan harga setnya hemat.',
        createdAt: daysAgo(23),
      },
      {
        slug: 'tas-kanvas-sekolah-lukis-tangan-estetik',
        rating: 4,
        comment: 'Lukisannya bagus, muat banyak buku.',
        createdAt: daysAgo(23),
      },
      {
        slug: 'kaos-olahraga-sekolah-dry-fit',
        rating: 5,
        comment: 'Cepat kering dan nyaman dipakai olahraga.',
        createdAt: daysAgo(22),
      },
    ],
  },
];

interface CatalogEntry {
  productId: number;
  productSlug: string;
  productName: string;
  productImage: string | null;
  unitPrice: number;
  priceAdjustment: number;
  weight: number;
  sellerId: number;
  sellerName: string;
  sellerRole: SellerRole;
  variantId: number;
  variantSku: string;
  variantSize: string;
}

async function seed(): Promise<void> {
  // Hash outside the transaction so the connection is not held during bcrypt.
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  const result = await db.transaction(async (tx) => {
    const markers = DEMO_ORDERS.map((order) => order.marker);
    const existingPayments = await tx
      .select({ id: payments.id })
      .from(payments)
      .where(inArray(payments.externalOrderId, markers));

    if (existingPayments.length === markers.length) {
      return 'skipped' as const;
    }

    if (existingPayments.length > 0) {
      throw new Error(
        'Data demo hanya terisi sebagian. Periksa payments dengan external_order_id berawalan demo-history-.',
      );
    }

    let [user] = await tx.select().from(users).where(eq(users.email, DEMO_EMAIL)).limit(1);

    if (!user) {
      [user] = await tx
        .insert(users)
        .values({
          name: 'Demo Schoolyshop',
          email: DEMO_EMAIL,
          passwordHash,
          phone: DEMO_PHONE,
          role: 'user',
          status: 'active',
        })
        .returning();
    }

    if (!user) {
      throw new Error('Gagal membuat akun demo');
    }

    let [address] = await tx
      .select()
      .from(addresses)
      .where(and(eq(addresses.userId, user.id), eq(addresses.label, 'Rumah')))
      .limit(1);

    if (!address) {
      [address] = await tx
        .insert(addresses)
        .values({
          userId: user.id,
          label: 'Rumah',
          recipientName: user.name,
          phone: DEMO_PHONE,
          address: 'Jl. Contoh No. 1',
          areaId: 'IDNP6IDNC148IDND63',
          district: 'Coblong',
          city: 'Bandung',
          province: 'Jawa Barat',
          postalCode: '40115',
          note: null,
          isPrimary: true,
        })
        .returning();
    }

    if (!address) {
      throw new Error('Gagal membuat alamat demo');
    }

    const catalog = new Map<string, CatalogEntry>();

    for (const [index, spec] of DEMO_ORDERS.entries()) {
      const preparedItems: Array<CatalogEntry & { qty: number; subtotal: number }> = [];

      for (const item of spec.items) {
        let entry = catalog.get(item.slug);

        if (!entry) {
          const [product] = await tx
            .select({
              id: products.id,
              slug: products.slug,
              name: products.name,
              image: products.image,
              price: products.price,
              weight: products.weight,
              sellerId: sellers.id,
              sellerName: sellers.name,
              sellerRole: sellers.role,
            })
            .from(products)
            .innerJoin(sellers, eq(products.sellerId, sellers.id))
            .where(eq(products.slug, item.slug))
            .limit(1);

          if (!product) {
            throw new Error(`Produk seed tidak ditemukan: ${item.slug}`);
          }

          const [variant] = await tx
            .select()
            .from(variants)
            .where(and(eq(variants.productId, product.id), eq(variants.size, item.size)))
            .limit(1);

          if (!variant) {
            throw new Error(`Varian ${item.size} tidak ditemukan untuk ${item.slug}`);
          }

          entry = {
            productId: product.id,
            productSlug: product.slug,
            productName: product.name,
            productImage: product.image,
            unitPrice: product.price + variant.priceAdjustment,
            priceAdjustment: variant.priceAdjustment,
            weight: product.weight,
            sellerId: product.sellerId,
            sellerName: product.sellerName,
            sellerRole: product.sellerRole,
            variantId: variant.id,
            variantSku: variant.sku,
            variantSize: variant.size,
          };
          catalog.set(item.slug, entry);
        }

        preparedItems.push({
          ...entry,
          qty: item.qty,
          subtotal: entry.unitPrice * item.qty,
        });
      }

      const subtotal = preparedItems.reduce((sum, item) => sum + item.subtotal, 0);
      const total = subtotal + SHIPPING_COST;
      const updatedAt =
        spec.returnRequest?.createdAt ??
        spec.shipment?.deliveredAt ??
        spec.shipment?.shippedAt ??
        spec.verifiedAt ??
        spec.createdAt;

      const [order] = await tx
        .insert(orders)
        .values({
          userId: user.id,
          status: spec.status,
          paymentStatus: 'paid',
          paymentMethod: 'Virtual Account BCA',
          subtotal,
          shippingCost: SHIPPING_COST,
          total,
          buyerName: user.name,
          buyerEmail: user.email,
          buyerPhone: user.phone ?? DEMO_PHONE,
          shippingLabel: address.label,
          recipientName: address.recipientName,
          shippingPhone: address.phone,
          shippingAddress: address.address,
          shippingAreaId: address.areaId,
          shippingDistrict: address.district,
          shippingCity: address.city,
          shippingProvince: address.province,
          shippingPostalCode: address.postalCode,
          shippingNote: address.note,
          courierCode: 'jne-reguler',
          courierName: 'JNE',
          courierService: 'Reguler',
          courierEta: '1-2 hari kerja',
          verifiedAt: spec.verifiedAt,
          verificationDecision: spec.verifiedAt === null ? null : 'approve',
          verificationReason: null,
          expiresAt: new Date(spec.createdAt.getTime() + DAY_MS),
          createdAt: spec.createdAt,
          updatedAt,
        })
        .returning({ id: orders.id });

      if (!order) {
        throw new Error(`Gagal membuat pesanan demo ${spec.status}`);
      }

      const createdItems = await tx
        .insert(orderItems)
        .values(
          preparedItems.map((item) => ({
            orderId: order.id,
            productId: item.productId,
            productSlug: item.productSlug,
            productName: item.productName,
            productImage: item.productImage,
            variantId: item.variantId,
            variantSku: item.variantSku,
            variantSize: item.variantSize,
            sellerId: item.sellerId,
            sellerName: item.sellerName,
            sellerRole: item.sellerRole,
            unitPrice: item.unitPrice,
            priceAdjustment: item.priceAdjustment,
            weight: item.weight,
            qty: item.qty,
            subtotal: item.subtotal,
            createdAt: spec.createdAt,
          })),
        )
        .returning();

      const paidAt = new Date(spec.createdAt.getTime() + 60 * 60 * 1000);

      await tx.insert(payments).values({
        orderId: order.id,
        userId: user.id,
        provider: 'local',
        externalOrderId: spec.marker,
        method: 'bca',
        methodLabel: 'Virtual Account BCA',
        vaNumber: `8808${String(index + 1).padStart(8, '0')}`,
        amount: total,
        status: 'paid',
        expiresAt: new Date(spec.createdAt.getTime() + DAY_MS),
        paidAt,
        createdAt: spec.createdAt,
        updatedAt: paidAt,
      });

      if (spec.shipment) {
        const [shipment] = await tx
          .insert(shipments)
          .values({
            orderId: order.id,
            provider: 'local',
            courierCode: 'jne-reguler',
            courier: 'JNE',
            service: 'Reguler',
            trackingNumber: `DEMO-${spec.marker.toUpperCase()}`,
            status: spec.shipment.status,
            recipientName: address.recipientName,
            phone: address.phone,
            address: address.address,
            areaId: address.areaId,
            district: address.district,
            city: address.city,
            province: address.province,
            postalCode: address.postalCode,
            note: address.note,
            shippedAt: spec.shipment.shippedAt,
            deliveredAt: spec.shipment.deliveredAt,
            createdAt: spec.shipment.shippedAt,
            updatedAt: spec.shipment.deliveredAt ?? spec.shipment.shippedAt,
          })
          .returning({ id: shipments.id });

        if (!shipment) {
          throw new Error(`Gagal membuat pengiriman demo ${spec.status}`);
        }

        const events = [
          {
            shipmentId: shipment.id,
            status: 'Dikirim',
            location: 'Bandung',
            description: 'Paket diserahkan ke kurir JNE',
            occurredAt: spec.shipment.shippedAt,
            createdAt: spec.shipment.shippedAt,
          },
        ];

        if (spec.shipment.deliveredAt) {
          events.push({
            shipmentId: shipment.id,
            status: 'Selesai',
            location: 'Tujuan',
            description: 'Paket diterima pembeli',
            occurredAt: spec.shipment.deliveredAt,
            createdAt: spec.shipment.deliveredAt,
          });
        }

        await tx.insert(trackingEvents).values(events);
      }

      if (spec.returnRequest) {
        const returnable = createdItems.find((item) => item.productId !== null);

        if (!returnable) {
          throw new Error(`Tidak ada item yang bisa diretur pada pesanan ${spec.status}`);
        }

        const [request] = await tx
          .insert(returns)
          .values({
            userId: user.id,
            orderId: order.id,
            status: 'Menunggu Keputusan',
            createdAt: spec.returnRequest.createdAt,
            updatedAt: spec.returnRequest.createdAt,
          })
          .returning({ id: returns.id });

        if (!request) {
          throw new Error('Gagal membuat pengajuan retur demo');
        }

        await tx.insert(returnItems).values({
          returnId: request.id,
          orderItemId: returnable.id,
          productId: returnable.productId,
          productName: returnable.productName,
          variantId: returnable.variantId,
          variantSize: returnable.variantSize,
          qty: returnable.qty,
          reason: spec.returnRequest.reason,
          createdAt: spec.returnRequest.createdAt,
        });
      }

      if (spec.reviews) {
        const values = spec.reviews.map((review) => {
          const item = createdItems.find((row) => row.productId === catalog.get(review.slug)?.productId);

          if (!item) {
            throw new Error(`Item ulasan tidak ditemukan pada pesanan ${spec.status}: ${review.slug}`);
          }

          return {
            userId: user.id,
            orderId: order.id,
            orderItemId: item.id,
            productId: item.productId,
            productName: item.productName,
            rating: review.rating,
            comment: review.comment,
            createdAt: review.createdAt,
          };
        });

        await tx.insert(reviews).values(values);
      }
    }

    return 'created' as const;
  });

  if (result === 'skipped') {
    console.log(`Akun demo ${DEMO_EMAIL} sudah memiliki riwayat lengkap; tidak ada data baru.`);
    return;
  }

  console.log(`Akun demo ${DEMO_EMAIL} dibuat dengan ${DEMO_ORDERS.length} pesanan.`);
  console.log(`Password: ${DEMO_PASSWORD}`);
}

try {
  await seed();
} catch (error) {
  console.error('Gagal membuat akun demo', error);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}
