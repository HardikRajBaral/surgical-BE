import { prisma } from "@/lib/prisma";
import { CreateInventorySchema } from "@/lib/validation/inventory";


export async function GET() {
  try {
    const inventory = await prisma.inventory.findMany();
    return NextResponse.json(inventory);
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to fetch inventory" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    const parsed = CreateInventorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const inventory = await prisma.inventory.create({
      data: parsed.data,
    });

    return NextResponse.json(inventory, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: "Failed to create inventory" },
      { status: 500 }
    );
  }
}