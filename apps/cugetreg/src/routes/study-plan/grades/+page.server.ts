import { env as privateEnv } from '$env/dynamic/private';
import { env } from '$env/dynamic/public';
import { tryCatch } from '$lib/async-handler';

import { error as SvelteError, redirect } from '@sveltejs/kit';

import {
  StudyPlanDetailResponseSchema,
  StudyPlanGradesResponseSchema,
} from '@cugetreg/zod-schemas';

import type { PageServerLoad } from './$types';

const API_BASE = privateEnv.API_URL
  ? `${privateEnv.API_URL}/api/v1`
  : env.PUBLIC_API_URL;

export const load: PageServerLoad = async ({ fetch, url }) => {
  const planId = url.searchParams.get('planId');
  if (!planId) {
    throw redirect(302, '/study-plan');
  }

  const [[res, err], [planRes, planErr]] = await Promise.all([
    tryCatch(fetch(`${API_BASE}/study-plans/${planId}/grades`)),
    tryCatch(fetch(`${API_BASE}/study-plans/${planId}`)),
  ]);
  if (err || !res?.ok) {
    throw SvelteError(500, 'Error fetching grades');
  }
  if (planErr || !planRes?.ok) {
    throw SvelteError(500, 'Error fetching study plan');
  }
  const { data: grades } = StudyPlanGradesResponseSchema.parse(
    await res.json(),
  );
  const {
    data: { plan },
  } = StudyPlanDetailResponseSchema.parse(await planRes.json());

  return { planId, grades, studyProgram: plan.studyProgram };
};
