const test = require("node:test");
const assert = require("node:assert/strict");

const {
    EXT,
    UUID,
    dish,
    createOkImg,
    isValidDishInput
} = require("../logic");

test("supports JPEG, PNG and WebP images", () => {
    assert.equal(EXT["image/jpeg"], "jpg");
    assert.equal(EXT["image/png"], "png");
    assert.equal(EXT["image/webp"], "webp");
});

test("validates UUID format", () => {
    assert.equal(UUID.test("123e4567-e89b-12d3-a456-426614174000"), true);
    assert.equal(UUID.test("invalid-id"), false);
});

test("maps database dish fields to API format", () => {
    const result = dish({
        id: "dish-1",
        restaurant_id: "rest-1",
        name: "Burger",
        description: "Veg burger",
        price_paise: 15000,
        category: "Fast Food",
        veg: 1,
        image_url: "/api/uploads/123e4567-e89b-12d3-a456-426614174000.jpg",
        available: 1
    });

    assert.equal(result.restaurantId, "rest-1");
    assert.equal(result.price, 150);
    assert.equal(result.veg, true);
    assert.equal(result.available, true);
});

test("accepts valid local upload image URL", () => {
    const okImg = createOkImg("cdn.example.com");
    assert.equal(
        okImg("/api/uploads/123e4567-e89b-12d3-a456-426614174000.jpg"),
        true
    );
});

test("accepts valid CDN image URL", () => {
    const okImg = createOkImg("cdn.example.com");
    assert.equal(okImg("https://cdn.example.com/dishes/burger.jpg"), true);
});

test("rejects unsupported image URL", () => {
    const okImg = createOkImg("cdn.example.com");
    assert.equal(okImg("https://unknown.com/image.jpg"), false);
});

test("accepts valid dish input", () => {
    const okImg = createOkImg("cdn.example.com");
    assert.equal(
        isValidDishInput({
            name: "Burger",
            price: 150,
            imageUrl: "/api/uploads/123e4567-e89b-12d3-a456-426614174000.jpg"
        }, okImg),
        true
    );
});

test("rejects dish price below minimum", () => {
    assert.equal(
        isValidDishInput({ name: "Burger", price: 0.5, imageUrl: "" }, createOkImg()),
        false
    );
});

test("rejects dish price above maximum", () => {
    assert.equal(
        isValidDishInput({ name: "Burger", price: 10001, imageUrl: "" }, createOkImg()),
        false
    );
});

test("rejects dish name exceeding 80 characters", () => {
    assert.equal(
        isValidDishInput({ name: "A".repeat(81), price: 100, imageUrl: "" }, createOkImg()),
        false
    );
});
