/**
 * 과제 07-01 — 에러 예산 소진율 알림
 *
 * 에러율을 "얼마나 급한가"로 바꾸고, 두 시간 구간의 에러율을 보고 어떤 알림 규칙이 발화하는지 결정한다.
 * 모니터링 시스템의 알림부다 — 02가 만든 errorRate가 여기로 들어온다.
 *
 * 명세:  tests/07-01-burn-rate-alert/index.test.ts ← **먼저 읽어라.** 무엇을 만들지는 거기 있다
 * 판정:  pnpm test 07-01
 * 막히면: docs/07-slo-and-error-budget.md
 */

// 비율은 0~1로 전달한다. SLO 99.9%는 0.999, 에러율 1%는 0.01이다.
// window는 최근 5분이나 최근 1시간처럼 에러율을 집계한 구간을 뜻한다.

export interface AlertRule {
	name: string;
	severity: 'page' | 'ticket';
	longWindowHours: number;
	shortWindowHours: number;
	burnRateThreshold: number;
}

export interface WindowMeasurement {
	/** 긴 집계 구간에서 관측된 에러율. */
	longErrorRate: number;
	/** 짧은 집계 구간에서 관측된 에러율. */
	shortErrorRate: number;
}

/**
 * 99.9% SLO에 권장되는 세 규칙.
 *
 * 🎯 TODO: 문서의 표를 그대로 채워라. 이름은 `fast-burn` · `medium-burn` · `slow-burn`이고
 *          순서는 급한 것부터다. 짧은 집계 구간은 시간 단위로 적는다(5분 = 5/60).
 */
export const STANDARD_RULES: AlertRule[] = [];

/** 에러 예산 = 1 - SLO. */
export function errorBudget(slo: number): number {
	// 🎯 TODO: 구현하라
	throw new Error('TODO: errorBudget');
}

/** 시간 기반 SLO의 예산(분) = 기간(일) × 24 × 60 × (1 - SLO). */
export function budgetMinutes(slo: number, periodDays: number): number {
	// 🎯 TODO: 구현하라
	throw new Error('TODO: budgetMinutes');
}

/** 소진율 = 실제 에러율 ÷ 허용 에러율. */
export function burnRate(errorRate: number, slo: number): number {
	// 🎯 TODO: 구현하라
	throw new Error('TODO: burnRate');
}

/**
 * 예산 전액 기준 고갈 시간(시간) = 기간(일) × 24 ÷ 소진율.
 * 예: 기간 30일, 소진율 10 → 720 ÷ 10 = 72시간.
 *
 * 힌트: 소진율 1이 "기간이 끝나는 순간 정확히 다 쓴다"를 뜻한다는 정의에서 식이 나온다.
 *       소진율이 0 이하일 때의 반환값이 명세에 못 박혀 있다.
 */
export function timeToExhaustionHours(burn: number, periodDays: number): number {
	// 🎯 TODO: 구현하라
	throw new Error('TODO: timeToExhaustionHours');
}

/**
 * 규칙별로 두 집계 구간을 평가해 발화한 규칙 이름을 낸다.
 *
 * 힌트 1: 두 집계 구간이 **모두** 임계 이상일 때만 발화한다. 짧은 집계 구간이 왜 필요한지 명세에 있다.
 * 힌트 2: 측정값이 없는 규칙의 처리가 명세에 못 박혀 있다.
 * 힌트 3: 반환 순서에 규칙이 있다.
 */
export function evaluateAlerts(
	slo: number,
	measured: Record<string, WindowMeasurement>,
	rules: AlertRule[],
): string[] {
	// 🎯 TODO: 구현하라
	throw new Error('TODO: evaluateAlerts');
}
