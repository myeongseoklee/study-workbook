/**
 * 과제 04-01 — RED 집계기
 *
 * 스팬 목록에서 서비스별 Rate·Errors·Duration을 만든다. 모니터링 시스템의
 * "2층"(서비스별 동형 테이블)에 해당한다 — 1층이 빨개졌을 때 범위를 좁히는 화면이다.
 *
 * 명세:  tests/04-01-red-aggregator/index.test.ts ← **먼저 읽어라.** 무엇을 만들지는 거기 있다
 * 판정:  pnpm test 04-01
 * 막히면: docs/04-red-method.md
 */

/** 서비스가 처리한 요청 하나. */
export interface Span {
	service: string;
	durationMs: number;
	failed: boolean;
}

export interface RedRow {
	service: string;
	/** 초당 요청 수. */
	rate: number;
	/** 실패 건수. */
	errors: number;
	/** 실패 건수 ÷ 전체 건수. */
	errorRatio: number;
	/** p99 처리 시간(ms). */
	durationP99Ms: number;
}

/**
 * 처리 시간 표본에서 퍼센타일(백분위수)을 구한다.
 *
 * 평균이 전체 값을 더해서 나눈 값이라면, 퍼센타일은 작은 값부터 줄을 세웠을 때
 * 어느 위치까지 왔는지를 나타내는 값이다. p99는 요청의 적어도 99%가 그 시간
 * 이하로 끝났다는 뜻이다. 평균만으로 잘 드러나지 않는 느린 요청을 볼 때 쓴다.
 *
 * 예를 들어 요청 100건의 처리 시간을 짧은 순서로 세우면,
 * 이 과제의 방식에서 p50은 50번째 값, p99는 99번째 값이다.
 * p99가 800ms라면 100건 중 적어도 99건이 800ms 이하로 끝났다는 뜻이다.
 * 가장 느린 나머지 요청이 얼마나 오래 걸렸는지까지 알려주지는 않는다.
 *
 * samples는 처리 시간 표본 배열이다. phi는 고를 위치를 0~1 비율로 표현한 값이다.
 * p50을 구하려면 phi=0.5, p99를 구하려면 phi=0.99를 전달한다.
 * 반환값은 비율이 아니라 선택된 처리 시간이다. 표본이 ms라면 결과도 ms다.
 *
 * 이 과제는 최근접 순위(nearest-rank) 방식을 쓴다. 표본 수가 n이면
 * phi × n을 올림한 순위의 값을 고른다. 예를 들어 10건의 p99는
 * 9.9번째를 올림한 10번째 값이다. 적은 표본에서는 p99가 최댓값일 수 있다.
 * 값 사이를 계산하는 방식도 있지만, 여기서는 실제 표본 하나를 고른다.
 *
 * 힌트: `index = ceil(phi × n) - 1`이고 0 밑으로 내려가지 않게 자른다.
 *       순위는 1부터, 배열 인덱스는 0부터 시작하므로 1을 뺀다.
 *       `noUncheckedIndexedAccess`가 켜져 있으니 인덱싱 결과가 undefined일 수 있다는
 *       것을 타입이 알려줄 것이다.
 */
export function percentile(samples: number[], phi: number): number | null {
	// 🎯 TODO: 구현하라
	throw new Error('TODO: percentile');
}

/**
 * 서비스별로 묶어 RED 세 지표를 만든다.
 *
 * 힌트 1: 요청 수와 실패 수는 같은 요청 집합에서 얻어야 한다. 한 번 묶은 그룹에서 둘 다 계산하라.
 * 힌트 2: Duration이 실패 스팬을 포함하는지 여부는 명세에 못 박혀 있다. 왜 그런지도.
 * 힌트 3: 정렬 기준이 심각도가 아니다. 왜인지 명세의 힌트를 읽어라.
 */
export function aggregateRed(spans: Span[], windowSec: number): RedRow[] {
	// 🎯 TODO: 구현하라
	throw new Error('TODO: aggregateRed');
}

/**
 * 기대 서비스 목록 중 지표를 내지 않는 것을 찾는다 (사전순).
 */
export function findMissingServices(rows: RedRow[], expectedServices: string[]): string[] {
	// 🎯 TODO: 구현하라
	throw new Error('TODO: findMissingServices');
}
