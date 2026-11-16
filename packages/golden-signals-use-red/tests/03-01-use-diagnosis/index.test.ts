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

describe('diagnoseResource — 항목별 판정 규칙이 다르다', () => {
	it.each([
		{
			case: 'CPU가 바빴지만 사용률은 의심선 아래이고 대기·에러가 없다',
			input: sample({ name: 'cpu', utilizationPct: 68, saturation: 0, errorsDelta: 0 }),
			expected: { name: 'cpu', verdict: 'ok', reasons: [] },
		},
		{
			case: '스레드 풀이 70%를 넘게 사용됐지만 큐가 비어 있고 에러가 없다',
			input: sample({ name: 'thread-pool', utilizationPct: 82, saturation: 0, errorsDelta: 0 }),
			expected: { name: 'thread-pool', verdict: 'watch', reasons: ['utilization-high'] },
		},
		{
			case: '커넥션 풀 사용률은 낮아도 대기 요청이 하나 있다',
			input: sample({ name: 'db-pool', utilizationPct: 35, saturation: 1, errorsDelta: 0 }),
			expected: { name: 'db-pool', verdict: 'problem', reasons: ['saturated'] },
		},
		{
			case: '네트워크 사용률은 낮아도 이번 구간에 드롭 오류가 증가했다',
			input: sample({ name: 'nic', utilizationPct: 12, saturation: 0, errorsDelta: 3 }),
			expected: { name: 'nic', verdict: 'problem', reasons: ['errors-increasing'] },
		},
	])('$case', ({ input, expected }) => {
		expect(diagnoseResource(input)).toEqual(expected);
	});

	it('세 값이 모두 정상이면 ok이고 근거가 없다', () => {
		expect(diagnoseResource(sample({ name: 'cpu' }))).toEqual({
			name: 'cpu',
			verdict: 'ok',
			reasons: [],
		});
	});

	it('사용률 70% 이상은 problem이 아니라 watch다 (경계값 포함)', () => {
		expect(diagnoseResource(sample({ name: 'cpu', utilizationPct: 69.9 })).verdict).toBe('ok');
		retrace(
			'Gregg는 "beyond 70%부터 문제가 될 수 있다"고 말한다 — 확정이 아니라 의심이다. ' +
				'70을 problem으로 올리면 정상 부하의 서버가 전부 빨개져서 판정이 무의미해진다. ' +
				'경계는 >= 70이다.',
			() => {
				const r = diagnoseResource(sample({ name: 'cpu', utilizationPct: 70 }));
				expect(r.verdict).toBe('watch');
				expect(r.reasons).toEqual(['utilization-high']);
			},
		);
	});

	it('포화는 0이 아니면 problem이다 — 사용률과 달리 임계선이 0이다', () => {
		const r = diagnoseResource(sample({ name: 'db-pool', saturation: 1 }));
		retrace(
			'큐에 하나라도 앉아 있으면 누군가 기다린 것이다. 포화에 "안전한 값"을 잡으려는 ' +
				'시도 자체가 오류다 — 사용률의 70% 같은 임계선을 포화에 적용하면 안 된다.',
			() => {
				expect(r.verdict).toBe('problem');
				expect(r.reasons).toContain('saturated');
			},
		);
	});

	it('에러는 증가 중일 때만 근거가 된다 — 0이면 근거가 아니다', () => {
		expect(diagnoseResource(sample({ name: 'nic', errorsDelta: 0 })).verdict).toBe('ok');
		const r = diagnoseResource(sample({ name: 'nic', errorsDelta: 3 }));
		retrace(
			'errorsDelta는 이번 구간에 늘어난 개수다. 누적 카운터를 그대로 받으면 과거의 ' +
				'에러가 영원히 현재의 장애로 보고된다 — 그래서 절대값이 아니라 증분을 본다.',
			() => {
				expect(r.verdict).toBe('problem');
				expect(r.reasons).toContain('errors-increasing');
			},
		);
	});

	it('근거는 해석이 값싼 순서로 정렬된다 — 에러, 포화, 사용률', () => {
		const r = diagnoseResource(
			sample({ name: 'disk', utilizationPct: 95, saturation: 4, errorsDelta: 2 }),
		);
		retrace(
			'Gregg는 에러를 먼저 봐도 된다고 말한다 — 해석에 판단이 거의 필요 없기 때문이다. ' +
				'"드롭 패킷 12000개"는 그 자체로 결론에 가깝지만 "CPU 68%"는 아무 결론도 아니다.',
			() => {
				expect(r.reasons).toEqual(['errors-increasing', 'saturated', 'utilization-high']);
			},
		);
	});
});

describe('diagnoseResource — 병렬 자원의 사용률은 판정 근거가 아니다', () => {
	it('parallel 자원은 사용률 100%여도 그것만으로 watch가 되지 않는다', () => {
		const r = diagnoseResource(sample({ name: 'nvme', utilizationPct: 100, parallel: true }));
		retrace(
			'시간 기반 %util 100%는 "적어도 하나가 진행 중이었다"는 뜻뿐이다. SSD·NVMe·RAID는 ' +
				'내부 병렬성 때문에 100%에서도 여유가 있고, 오히려 병렬 작업을 줘야 최고 성능이 난다.',
			() => {
				expect(r.verdict).toBe('ok');
				expect(r.reasons).toEqual(['utilization-unreliable']);
			},
		);
	});

	it('병렬 자원이라도 포화(큐 깊이)는 그대로 problem이다', () => {
		const r = diagnoseResource(
			sample({ name: 'nvme', utilizationPct: 100, saturation: 6, parallel: true }),
		);
		expect(r.verdict).toBe('problem');
		expect(r.reasons).toEqual(['saturated', 'utilization-unreliable']);
	});
});

describe('diagnoseResample — 관측 공백을 초록으로 처리하지 않는다', () => {
	it('세 값이 모두 null이면 unobserved다', () => {
		const r = diagnoseResource({
			name: 'interconnect',
			utilizationPct: null,
			saturation: null,
			errorsDelta: null,
		});
		expect(r).toEqual({ name: 'interconnect', verdict: 'unobserved', reasons: ['unobserved'] });
	});

	it('일부만 null이면 관측된 값으로 판정하되 verdict를 ok 밑으로 내리지 않는다', () => {
		const r = diagnoseResource(sample({ name: 'mem', saturation: null }));
		retrace(
			'남은 값이 전부 정상이라고 ok로 두면, 포화를 아예 못 재고 있는 자원이 대시보드에서 ' +
				'초록으로 보인다. 모르는 것은 좋은 것이 아니므로 최소 watch로 올린다.',
			() => {
				expect(r.verdict).toBe('watch');
				expect(r.reasons).toEqual(['unobserved']);
			},
		);
	});

	it('관측된 값이 problem이면 null이 있어도 problem이다', () => {
		const r = diagnoseResource(sample({ name: 'mem', saturation: 2, errorsDelta: null }));
		expect(r.verdict).toBe('problem');
		expect(r.reasons).toEqual(['saturated', 'unobserved']);
	});

	it.each([
		{
			case: '사용률을 못 재고 포화와 오류만 정상으로 관측했다',
			input: { name: 'cpu', utilizationPct: null, saturation: 0, errorsDelta: 0 },
		},
		{
			case: '포화를 못 재고 사용률과 오류만 정상으로 관측했다',
			input: { name: 'db-pool', utilizationPct: 35, saturation: null, errorsDelta: 0 },
		},
		{
			case: '오류 증가량을 못 재고 사용률과 포화만 정상으로 관측했다',
			input: { name: 'nic', utilizationPct: 12, saturation: 0, errorsDelta: null },
		},
	])('$case → watch와 unobserved 근거를 남긴다', ({ input }) => {
		expect(diagnoseResource(input)).toEqual({
			name: input.name,
			verdict: 'watch',
			reasons: ['unobserved'],
		});
	});

	it.each([
		{
			case: '사용률만 관측됐고 35%다',
			input: { name: 'cpu', utilizationPct: 35, saturation: null, errorsDelta: null },
			expected: { verdict: 'watch', reasons: ['unobserved'] },
		},
		{
			case: '사용률만 관측됐고 75%다',
			input: { name: 'cpu', utilizationPct: 75, saturation: null, errorsDelta: null },
			expected: { verdict: 'watch', reasons: ['utilization-high', 'unobserved'] },
		},
		{
			case: '포화만 관측됐고 대기열이 비었다',
			input: { name: 'db-pool', utilizationPct: null, saturation: 0, errorsDelta: null },
			expected: { verdict: 'watch', reasons: ['unobserved'] },
		},
		{
			case: '포화만 관측됐고 대기 요청이 하나 있다',
			input: { name: 'db-pool', utilizationPct: null, saturation: 1, errorsDelta: null },
			expected: { verdict: 'problem', reasons: ['saturated', 'unobserved'] },
		},
		{
			case: '오류 증가량만 관측됐고 0이다',
			input: { name: 'nic', utilizationPct: null, saturation: null, errorsDelta: 0 },
			expected: { verdict: 'watch', reasons: ['unobserved'] },
		},
		{
			case: '오류 증가량만 관측됐고 2다',
			input: { name: 'nic', utilizationPct: null, saturation: null, errorsDelta: 2 },
			expected: { verdict: 'problem', reasons: ['errors-increasing', 'unobserved'] },
		},
	])('$case — 관측된 하나의 값으로 판정하고 나머지 둘의 공백을 표시한다', ({ input, expected }) => {
		expect(diagnoseResource(input)).toEqual({ name: input.name, ...expected });
	});

	it('모든 값이 미관측이어도 parallel 표시는 관측 공백을 가리지 않는다', () => {
		const r = diagnoseResource({
			name: 'nvme',
			utilizationPct: null,
			saturation: null,
			errorsDelta: null,
			parallel: true,
		});
		expect(r).toEqual({ name: 'nvme', verdict: 'unobserved', reasons: ['unobserved'] });
	});
});

describe('diagnoseResource — 여러 신호가 겹치면 가장 높은 심각도를 유지한다', () => {
	it.each([
		{
			case: '사용률이 높아도 포화가 있으면 problem이다',
			input: sample({ name: 'db-pool', utilizationPct: 85, saturation: 1, errorsDelta: 0 }),
			reasons: ['saturated', 'utilization-high'],
		},
		{
			case: '오류 증가와 높은 사용률이 함께 있어도 problem이다',
			input: sample({ name: 'cpu', utilizationPct: 90, saturation: 0, errorsDelta: 2 }),
			reasons: ['errors-increasing', 'utilization-high'],
		},
		{
			case: '오류·포화·높은 사용률이 모두 있어도 problem이며 근거 순서를 유지한다',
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

describe('rankBottlenecks — 무엇을 먼저 볼지 순서를 낸다', () => {
	it('problem → watch → unobserved → ok 순이고, 동급은 이름 사전순이다', () => {
		const out = rankBottlenecks([
			sample({ name: 'zeta' }),
			sample({ name: 'cpu', utilizationPct: 80 }),
			{ name: 'bus', utilizationPct: null, saturation: null, errorsDelta: null },
			sample({ name: 'alpha' }),
			sample({ name: 'db-pool', saturation: 3 }),
		]);
		retrace(
			'unobserved를 ok 아래로 두면 "못 보고 있는 자원"이 목록 끝으로 밀려 영원히 안 보인다. ' +
				'모르는 것은 정상보다 위에 있어야 한다.',
			() => {
				expect(out.map((f) => f.name)).toEqual(['db-pool', 'cpu', 'bus', 'alpha', 'zeta']);
			},
		);
	});

	it('빈 목록은 빈 목록을 낸다', () => {
		expect(rankBottlenecks([])).toEqual([]);
	});

});
