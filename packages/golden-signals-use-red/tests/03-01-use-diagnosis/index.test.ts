/**
 * 과제 03-01의 명세 — USE 진단기
 *
 * 이 파일이 과제의 정의다. `src/03-01-use-diagnosis/index.ts`를 채워 여기를 통과시켜라.
 * 이 파일은 고치지 않는다. 고쳐야 할 것 같으면 구현이 아니라 이해가 틀렸을
 * 가능성이 먼저다 — docs/03-use-method.md를 다시 읽어라.
 *
 * 실행: pnpm test 03-01
 */
import { retrace } from '@study/testkit';
import { describe, expect, it } from 'vitest';
import { diagnoseResource, rankBottlenecks } from '../../src/03-01-use-diagnosis';
import type { ResourceSample } from '../../src/03-01-use-diagnosis';

function sample(over: Partial<ResourceSample> & { name: string }): ResourceSample {
	return { utilizationPct: 10, saturation: 0, errorsDelta: 0, ...over };
}

/**
 * 과제의 관측 공백 정책:
 * - U/S/E가 전부 null이면 판정 불가 상태인 unobserved다.
 * - 일부만 null이면 관측 공백 자체를 조사 대상으로 삼아 최소 watch다.
 * - 관측된 값에서 problem 신호가 나오면 공백이 있어도 problem을 유지한다.
 * - 공백은 장애 증거가 아니므로, 미관측만으로 problem으로 올리지는 않는다.
 *
 * 이는 USE 원문의 측정 규칙이 아니라, 공백을 숨기지 않고 문제 신호와 구분하기 위한
 * 이 과제의 출력 정책이다.
 */
describe('diagnoseResource — 관측된 신호로 자원을 판정한다', () => {
	it.each([
		{ case: '사용률 68%는 의심선 아래다', utilizationPct: 68, verdict: 'ok', reasons: [] },
		{ case: '사용률 69.9%도 의심선 아래다', utilizationPct: 69.9, verdict: 'ok', reasons: [] },
		{
			case: '사용률 70%부터는 확정 문제가 아니라 주의다',
			utilizationPct: 70,
			verdict: 'watch',
			reasons: ['utilization-high'],
		},
		{
			case: '사용률 82%도 주의이며 포화가 없으면 problem은 아니다',
			utilizationPct: 82,
			verdict: 'watch',
			reasons: ['utilization-high'],
		},
	])('$case', ({ utilizationPct, verdict, reasons }) => {
		expect(diagnoseResource(sample({ name: 'cpu', utilizationPct }))).toEqual({
			name: 'cpu',
			verdict,
			reasons,
		});
	});

	it.each([
		{ case: '대기열이 비어 있다', saturation: 0, verdict: 'ok', reasons: [] },
		{
			case: '대기 요청이 하나라도 있으면 포화다',
			saturation: 1,
			verdict: 'problem',
			reasons: ['saturated'],
		},
	])('$case', ({ saturation, verdict, reasons }) => {
		expect(diagnoseResource(sample({ name: 'db-pool', saturation }))).toEqual({
			name: 'db-pool',
			verdict,
			reasons,
		});
	});

	it.each([
		{ case: '이번 구간에 오류 증가가 없다', errorsDelta: 0, verdict: 'ok', reasons: [] },
		{
			case: '이번 구간에 오류가 3개 증가했다',
			errorsDelta: 3,
			verdict: 'problem',
			reasons: ['errors-increasing'],
		},
	])('$case', ({ errorsDelta, verdict, reasons }) => {
		expect(diagnoseResource(sample({ name: 'nic', errorsDelta }))).toEqual({
			name: 'nic',
			verdict,
			reasons,
		});
	});

	it('에러 증가량은 누적치가 아니라 이번 구간의 증가분이다', () => {
		retrace(
			'누적 카운터를 그대로 쓰면 과거의 오류가 현재에도 계속 장애로 보고된다. ' +
				'그래서 입력은 이번 구간에 늘어난 errorsDelta다.',
			() => {
				expect(diagnoseResource(sample({ name: 'nic', errorsDelta: 0 })).verdict).toBe('ok');
				expect(diagnoseResource(sample({ name: 'nic', errorsDelta: 3 })).verdict).toBe('problem');
			},
		);
	});

	it.each([
		{
			case: '사용률이 높고 포화도 있으면 problem을 유지한다',
			input: sample({ name: 'db-pool', utilizationPct: 85, saturation: 1 }),
			reasons: ['saturated', 'utilization-high'],
		},
		{
			case: '오류 증가와 높은 사용률이 함께 있으면 problem을 유지한다',
			input: sample({ name: 'cpu', utilizationPct: 90, errorsDelta: 2 }),
			reasons: ['errors-increasing', 'utilization-high'],
		},
		{
			case: '세 신호가 모두 있으면 problem이고 근거는 에러·포화·사용률 순이다',
			input: sample({ name: 'disk', utilizationPct: 95, saturation: 4, errorsDelta: 2 }),
			reasons: ['errors-increasing', 'saturated', 'utilization-high'],
		},
	])('$case', ({ input, reasons }) => {
		expect(diagnoseResource(input)).toEqual({
			name: input.name,
			verdict: 'problem',
			reasons,
		});
	});
});

describe('diagnoseResource — 병렬 자원의 사용률은 판정 근거가 아니다', () => {
	it('parallel 자원은 사용률 100%여도 그것만으로 watch가 되지 않는다', () => {
		retrace(
			'시간 기반 %util 100%는 적어도 하나가 진행 중이었다는 뜻이다. SSD·NVMe·RAID처럼 ' +
				'병렬성이 있는 자원은 사용률만으로 포화를 판정하지 않는다.',
			() => {
				expect(
					diagnoseResource(sample({ name: 'nvme', utilizationPct: 100, parallel: true })),
				).toEqual({
					name: 'nvme',
					verdict: 'ok',
					reasons: ['utilization-unreliable'],
				});
			},
		);
	});

	it('parallel 자원도 대기열이 있으면 problem이다', () => {
		expect(
			diagnoseResource(sample({ name: 'nvme', utilizationPct: 100, saturation: 6, parallel: true })),
		).toEqual({
			name: 'nvme',
			verdict: 'problem',
			reasons: ['saturated', 'utilization-unreliable'],
		});
	});
});

describe('diagnoseResource — 관측 공백은 정상으로 간주하지 않는다', () => {
	it('세 값을 모두 못 재면 unobserved다', () => {
		expect(
			diagnoseResource({
				name: 'interconnect',
				utilizationPct: null,
				saturation: null,
				errorsDelta: null,
			}),
		).toEqual({ name: 'interconnect', verdict: 'unobserved', reasons: ['unobserved'] });
	});

	it.each([
		{
			case: '사용률을 못 재고 포화와 오류는 정상으로 관측했다',
			input: { name: 'cpu', utilizationPct: null, saturation: 0, errorsDelta: 0 },
		},
		{
			case: '포화를 못 재고 사용률과 오류는 정상으로 관측했다',
			input: { name: 'db-pool', utilizationPct: 35, saturation: null, errorsDelta: 0 },
		},
		{
			case: '오류 증가량을 못 재고 사용률과 포화는 정상으로 관측했다',
			input: { name: 'nic', utilizationPct: 12, saturation: 0, errorsDelta: null },
		},
	])('$case — 일부라도 못 재면 최소 watch다', ({ input }) => {
		expect(diagnoseResource(input)).toEqual({
			name: input.name,
			verdict: 'watch',
			reasons: ['unobserved'],
		});
	});

	it.each([
		{
			case: '사용률만 관측됐고 정상 범위인 35%다',
			input: { name: 'cpu', utilizationPct: 35, saturation: null, errorsDelta: null },
			verdict: 'watch',
			reasons: ['unobserved'],
		},
		{
			case: '사용률만 관측됐고 의심선 이상인 75%다',
			input: { name: 'cpu', utilizationPct: 75, saturation: null, errorsDelta: null },
			verdict: 'watch',
			reasons: ['utilization-high', 'unobserved'],
		},
		{
			case: '포화만 관측됐고 대기열이 비었다',
			input: { name: 'db-pool', utilizationPct: null, saturation: 0, errorsDelta: null },
			verdict: 'watch',
			reasons: ['unobserved'],
		},
		{
			case: '포화만 관측됐고 대기 요청이 하나 있다',
			input: { name: 'db-pool', utilizationPct: null, saturation: 1, errorsDelta: null },
			verdict: 'problem',
			reasons: ['saturated', 'unobserved'],
		},
		{
			case: '오류 증가량만 관측됐고 증가가 없다',
			input: { name: 'nic', utilizationPct: null, saturation: null, errorsDelta: 0 },
			verdict: 'watch',
			reasons: ['unobserved'],
		},
		{
			case: '오류 증가량만 관측됐고 2개 증가했다',
			input: { name: 'nic', utilizationPct: null, saturation: null, errorsDelta: 2 },
			verdict: 'problem',
			reasons: ['errors-increasing', 'unobserved'],
		},
	])('$case — 남은 값으로 판정하고 두 관측 공백을 표시한다', ({ input, verdict, reasons }) => {
		expect(diagnoseResource(input)).toEqual({ name: input.name, verdict, reasons });
	});

	it.each([
		{
			case: '사용률 미관측, 포화 관측',
			input: { name: 'db-pool', utilizationPct: null, saturation: 2, errorsDelta: 0 },
			expected: { verdict: 'problem', reasons: ['saturated', 'unobserved'] },
		},
		{
			case: '포화 미관측, 오류 증가 관측',
			input: { name: 'nic', utilizationPct: 12, saturation: null, errorsDelta: 2 },
			expected: { verdict: 'problem', reasons: ['errors-increasing', 'unobserved'] },
		},
		{
			case: '오류 미관측, 포화 관측',
			input: { name: 'mem', utilizationPct: 20, saturation: 2, errorsDelta: null },
			expected: { verdict: 'problem', reasons: ['saturated', 'unobserved'] },
		},
		{
			case: '사용률과 포화 미관측, 오류 증가 관측',
			input: { name: 'nic', utilizationPct: null, saturation: null, errorsDelta: 2 },
			expected: { verdict: 'problem', reasons: ['errors-increasing', 'unobserved'] },
		},
		{
			case: '사용률과 오류 미관측, 포화 관측',
			input: { name: 'db-pool', utilizationPct: null, saturation: 1, errorsDelta: null },
			expected: { verdict: 'problem', reasons: ['saturated', 'unobserved'] },
		},
		{
			case: '포화와 오류 미관측, 사용률만 높음',
			input: { name: 'cpu', utilizationPct: 85, saturation: null, errorsDelta: null },
			expected: { verdict: 'watch', reasons: ['utilization-high', 'unobserved'] },
		},
	])('$case — 공백을 표시하되 관측 신호의 심각도를 보존한다', ({ input, expected }) => {
		retrace(
			'미관측은 장애 증거가 아니다. 다만 관측된 problem 신호는 공백으로 낮추지 않고, ' +
				'사용률만 높은 경우에는 watch를 유지한다.',
			() => {
				expect(diagnoseResource(input)).toEqual({ name: input.name, ...expected });
			},
		);
	});

	it('모든 값이 미관측이면 parallel 여부와 관계없이 unobserved다', () => {
		expect(
			diagnoseResource({
				name: 'nvme',
				utilizationPct: null,
				saturation: null,
				errorsDelta: null,
				parallel: true,
			}),
		).toEqual({ name: 'nvme', verdict: 'unobserved', reasons: ['unobserved'] });
	});
});

describe('rankBottlenecks — 심각도가 높은 자원을 먼저 보여준다', () => {
	it('problem → watch → unobserved → ok 순이고, 동급은 이름 사전순이다', () => {
		const out = rankBottlenecks([
			sample({ name: 'zeta' }),
			sample({ name: 'cpu', utilizationPct: 80 }),
			{ name: 'bus', utilizationPct: null, saturation: null, errorsDelta: null },
			sample({ name: 'alpha' }),
			sample({ name: 'db-pool', saturation: 3 }),
		]);
		retrace(
			'unobserved를 ok 아래에 두면 못 보고 있는 자원이 목록 끝으로 밀린다. ' +
				'따라서 미관측은 정상보다 먼저 확인한다.',
			() => {
				expect(out.map((finding) => finding.name)).toEqual([
					'db-pool',
					'cpu',
					'bus',
					'alpha',
					'zeta',
				]);
			},
		);
	});

	it('빈 목록은 빈 목록을 낸다', () => {
		expect(rankBottlenecks([])).toEqual([]);
	});
});
