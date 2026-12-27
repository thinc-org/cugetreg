import publicCarts from "@/routes/publicCarts.js";
import { cartService } from "@/services/cartsService.js";
import { publicCartsService } from "@/services/publicCartsService.js";

import { beforeEach, expect, test, vi } from "vitest";

const { findUnique, findFirst } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
}));

vi.mock("@/db/clients.js", () => ({
  prisma: {
    cart: { findUnique },
    user: { findFirst },
  },
}));

vi.mock("@/routes/auth.js", () => ({
  middlewareAuth: vi.fn(),
}));

const cart = {
  id: "cart-1",
  userId: "owner-1",
  name: "My timetable",
  academicYear: 2026,
  semester: "FIRST",
  studyProgram: "REGULAR",
  visible: "PUB",
  isDefault: true,
  cartOrder: "0|hzzzzz:",
  items: [
    {
      id: "item-1",
      courseNo: "2110101",
      sectionNo: "1",
      color: "#ffffff",
      hidden: true,
      cartOrder: "0|hzzzzz:",
      isGraded: true,
      expectedGrade: 4,
      courseInfo: {
        courseNameTh: "วิชาทดสอบ",
        courseNameEn: "Test course",
        abbrName: "TEST",
        credit: 3,
        courses: [],
      },
    },
  ],
  activities: [
    {
      id: "activity-1",
      cartId: "cart-1",
      title: "Private activity",
      description: "Personal notes",
      dayOfWeek: "MON",
      periodStart: "09:00",
      periodEnd: "10:00",
      color: "#ffffff",
      hidden: true,
      cartOrder: "0|hzzzzz:",
    },
  ],
};

const privateCart = {
  ...cart,
  visible: "PVT",
};

beforeEach(() => {
  vi.resetAllMocks();
  // Model ownership filtering so removing userId from the query exposes the cart.
  findUnique.mockImplementation(
    async ({ where }: { where: { id: string; userId?: string } }) =>
      where.id === cart.id &&
      (where.userId === undefined || where.userId === cart.userId)
        ? cart
        : null,
  );
});

test("the owner can read private timetable details", async () => {
  const result = await cartService.getCartDetail(cart.userId, cart.id);

  expect(findUnique).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: cart.id, userId: cart.userId },
    }),
  );
  expect(result.cart.items[0]).toMatchObject({
    hidden: true,
    expectedGrade: "4",
  });
  expect(result.summary.expectedGPA).toBe(4);
  expect(result.cart.activityItems[0]).toMatchObject({
    title: "Private activity",
    description: "Personal notes",
  });
});

test.each(["PVT", "PUB"])(
  "another user cannot read private details of a %s timetable",
  async (visible) => {
    findUnique.mockImplementation(
      async ({ where }: { where: { id: string; userId?: string } }) =>
        where.id === cart.id &&
        (where.userId === undefined || where.userId === cart.userId)
          ? { ...cart, visible }
          : null,
    );

    await expect(
      cartService.getCartDetail("another-user", cart.id),
    ).rejects.toThrow("CART_NOT_FOUND");
  },
);

test("a missing timetable returns CART_NOT_FOUND", async () => {
  await expect(
    cartService.getCartDetail(cart.userId, "missing-cart"),
  ).rejects.toThrow("CART_NOT_FOUND");
});

test("public sharing still works without exposing grades or activities", async () => {
  findFirst.mockResolvedValue({ name: "Owner" });

  const result = await publicCartsService.getPublicCartDetail(cart.id);

  expect(result.owner).toBe("Owner");
  expect(result.cartDetail.cart.id).toBe(cart.id);
  expect(result.cartDetail.cart.items[0]).not.toHaveProperty("expectedGrade");
  expect(result.cartDetail.cart.items[0]).not.toHaveProperty("isGraded");
  expect(result.cartDetail.summary).not.toHaveProperty("expectedGPA");
  expect(result.cartDetail.cart).not.toHaveProperty("activityItems");
  expect(findUnique).toHaveBeenCalledWith(
    expect.objectContaining({ where: { id: cart.id } }),
  );
});

test("request private cart via public route should return 404", async () => {
  findUnique.mockResolvedValue(privateCart);

  const response = await publicCarts.request(`/${privateCart.id}`);

  expect(response.status).toBe(404);
  await expect(response.json()).resolves.toEqual({
    error: "PUBLIC_CART_NOT_FOUND_OR_PRIVATE",
  });
});
