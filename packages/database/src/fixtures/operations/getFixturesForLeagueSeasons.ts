import type { Fixture } from "@black-diamond/core/fixture";
import { getDatabase } from "../../mongodb.js";

/** Reads the complete fixture history needed to replay specific league seasons. */
export async function getFixturesForLeagueSeasons(leagueSeasons: Array<{ leagueId: number; season: number }>): Promise<Fixture[]> {
  if (leagueSeasons.length === 0) return [];
  return (await getDatabase()).collection<Fixture>("fixtures").find({
    $or: leagueSeasons.map(({ leagueId, season }) => ({ "league.id": leagueId, "league.season": season })),
  }).toArray();
}
