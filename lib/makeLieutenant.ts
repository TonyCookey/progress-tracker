import type { Session } from "next-auth";
import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError, assertBaseAccess } from "@/lib/auth";
import { sortName } from "@/lib/names";
import { createTeenSchema } from "@/lib/validation/teen";
import { parseOrThrow } from "@/lib/validation/parse";
import { assertGroupsInBase, assertHouseholdInBase } from "@/lib/validateBaseRefs";

const linkSchema = z.object({ linkTeenId: z.string().min(1) });
const createSchema = createTeenSchema.extend({ allowSameName: z.boolean().optional() });
const key = (name: string) => sortName(name).toLowerCase();

/**
 * "Make a lieutenant" for a new convert or first timer. The body is either
 *   - the new lieutenant's details, which creates them and links the record. If the base
 *     already has a lieutenant with that name, answers 409 with `matches` instead, unless
 *     `allowSameName` is set (someone can be both a first timer and a new convert); or
 *   - `{ linkTeenId }`, which links the record to that lieutenant and changes nothing on them.
 *
 * `link` must claim the record only while it has no lieutenant and return the rows changed,
 * so two people doing this at once can't create the lieutenant twice.
 */
export async function makeLieutenant(
  session: Session,
  body: unknown,
  recordBaseId: string | null,
  link: (tx: Prisma.TransactionClient, teenId: string) => Promise<{ count: number }>,
) {
  assertBaseAccess(session, recordBaseId);
  const claim = async (tx: Prisma.TransactionClient, teenId: string) => {
    if (!(await link(tx, teenId)).count) throw new ApiError(409, "They've already been made a lieutenant");
  };

  const linking = linkSchema.safeParse(body);
  if (linking.success) {
    const teen = await prisma.teen.findFirst({ where: { id: linking.data.linkTeenId, deletedAt: null } });
    if (!teen) throw new ApiError(404, "Lieutenant not found");
    assertBaseAccess(session, teen.baseId);
    if (recordBaseId && teen.baseId !== recordBaseId) throw new ApiError(400, "That lieutenant is in another base");
    await prisma.$transaction((tx) => claim(tx, teen.id));
    return NextResponse.json(teen);
  }

  const { allowSameName, squadIds = [], ...data } = parseOrThrow(createSchema, body);
  assertBaseAccess(session, data.baseId);
  await assertGroupsInBase(data.groupId ? [data.groupId] : [], data.baseId, "groupId");
  await assertGroupsInBase(squadIds, data.baseId, "squadIds");
  await assertHouseholdInBase(data.householdId, data.baseId);

  if (!allowSameName) {
    const teens = await prisma.teen.findMany({
      where: { baseId: data.baseId, deletedAt: null },
      select: { id: true, name: true, dateOfBirth: true, status: true, platoon: { select: { name: true } } },
    });
    const matches = teens.filter((t) => key(t.name) === key(data.name));
    if (matches.length) return NextResponse.json({ error: "There's already a lieutenant with this name", matches }, { status: 409 });
  }

  const teen = await prisma.$transaction(async (tx) => {
    const created = await tx.teen.create({
      data: {
        ...data,
        // Without a date joined they'd drop out of the membership-growth trend.
        dateJoined: data.dateJoined ?? new Date(),
        squadMemberships: { create: squadIds.map((id) => ({ group: { connect: { id } } })) },
      },
    });
    await claim(tx, created.id);
    return created;
  });
  return NextResponse.json(teen);
}
