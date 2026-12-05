const EXT = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
};

const UUID = /^[0-9a-f-]{36}$/;

function dish(d) {
    return {
        id: d.id,
        restaurantId: d.restaurant_id,
        name: d.name,
        description: d.description,
        price: d.price_paise / 100,
        category: d.category,
        veg: !!d.veg,
        imageUrl: d.image_url,
        available: !!d.available
    };
}

function createOkImg(cdnDomain) {
    return (u) => !u ||
        /^\/api\/uploads\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(u) ||
        (cdnDomain && u.startsWith(`https://${cdnDomain}/dishes/`));
}

function isValidDishInput(b, okImg) {
    const price = Math.round(Number(b.price) * 100);

    return !!b.name &&
        b.name.length >= 2 &&
        b.name.length <= 80 &&
        price >= 100 &&
        price <= 1000000 &&
        okImg(b.imageUrl);
}

module.exports = {
    EXT,
    UUID,
    dish,
    createOkImg,
    isValidDishInput
};
