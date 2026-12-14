import { env as privateEnv } from '$env/dynamic/private';
import { env } from '$env/dynamic/public';
import { tryCatch } from '$lib/async-handler';
import { convertUserInfo } from '$lib/utils/user';

import { error as SvelteError } from '@sveltejs/kit';

import {
  ListCurriculaResponseSchema,
  ListStudyPlansResponseSchema,
  StudyPlanDetailResponseSchema,
  UserResponseSchema,
} from '@cugetreg/zod-schemas';

import type { PageServerLoad } from './$types';

const API_BASE = privateEnv.API_URL
  ? `${privateEnv.API_URL}/api/v1`
  : env.PUBLIC_API_URL;

export const load: PageServerLoad = async ({ fetch, url }) => {
  const [userRes, userErr] = await tryCatch(fetch(`${API_BASE}/user`));
  if (userErr || !userRes?.ok) {
    throw SvelteError(500, 'Error fetching user');
  }
  const user = convertUserInfo(UserResponseSchema.parse(await userRes.json()));

  const [plansRes, plansErr] = await tryCatch(fetch(`${API_BASE}/study-plans`));
  if (plansErr || !plansRes?.ok) {
    throw SvelteError(500, 'Error fetching study plans');
  }
  const { data: plans } = ListStudyPlansResponseSchema.parse(
    await plansRes.json(),
  );

  const [curriculaRes, curriculaErr] = await tryCatch(
    fetch(`${API_BASE}/curricula`),
  );
  if (curriculaErr || !curriculaRes?.ok) {
    throw SvelteError(500, 'Error fetching curricula');
  }
  const { data: curricula } = ListCurriculaResponseSchema.parse(
    await curriculaRes.json(),
  );

  // Which plan to show: ?planId wins, else the user's pinned plan, else the first.
  const requestedId = url.searchParams.get('planId');
  const selected =
    plans.find((p) => p.id === requestedId) ??
    plans.find((p) => p.isDefault) ??
    plans[0] ??
    null;

  let detail = null;
  if (selected) {
    const [res, err] = await tryCatch(
      fetch(`${API_BASE}/study-plans/${selected.id}`),
    );
    if (err || !res?.ok) {
      throw SvelteError(500, 'Error fetching study plan');
    }
    detail = StudyPlanDetailResponseSchema.parse(await res.json()).data;
  }

  return { user, plans, curricula, detail };
};
