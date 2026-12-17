const categoryFallbackImages = {
    Electronics:
        "https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=800&q=80",
    Smartphones:
        "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=800&q=80",
    Fashion:
        "https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=800&q=80",
    Shoes:
        "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=800&q=80",
    Beauty:
        "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=800&q=80",
    Home:
        "https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=800&q=80",
    Kitchen:
        "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=800&q=80",
    Books:
        "https://images.unsplash.com/photo-1544947950-fa07a98d237f?auto=format&fit=crop&w=800&q=80",
    Gaming:
        "https://images.unsplash.com/photo-1593305841991-05c297ba4575?auto=format&fit=crop&w=800&q=80",
    Accessories:
        "https://images.unsplash.com/photo-1523206489230-c012c64b2b48?auto=format&fit=crop&w=800&q=80",
};

const defaultProductImage =
    "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80";

export function getProductImage(product) {
    if (!product) {
        return defaultProductImage;
    }

    const imageUrls = Array.isArray(product.imageUrls)
        ? product.imageUrls
        : [];

    const images = Array.isArray(product.images)
        ? product.images
        : [];

    const candidates = [
        product.image,
        product.imageUrl,
        ...images,
        ...imageUrls,
    ].filter(
        (image) =>
            typeof image === "string" &&
            image.trim().length > 0
    );

    if (candidates.length > 0) {
        return candidates[0];
    }

    return categoryFallbackImages[product.category] || defaultProductImage;
}

export function normalizeCustomerProduct(product) {
    const sellingPrice = Number(
        product?.discountPrice ?? product?.price ?? 0
    );

    const originalPrice = Number(
        product?.oldPrice ?? product?.originalPrice ?? product?.price ?? sellingPrice
    );

    const normalized = {
        ...product,
        id: product?.id ?? product?._id,
        name: product?.name || product?.title || product?.productName || "Product",
        title: product?.title || product?.name || product?.productName || "Product",
        price: sellingPrice,
        oldPrice: originalPrice,
        stock: Number(product?.stock ?? 0),
        rating: Number(product?.rating ?? 0),
        reviews: Number(product?.reviews ?? product?.reviewCount ?? 0),
    };

    const image = getProductImage(normalized);

    return {
        ...normalized,
        image,
        images: Array.isArray(normalized.images) && normalized.images.length > 0
            ? normalized.images
            : [image],
    };
}
