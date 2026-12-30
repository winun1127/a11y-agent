---
id: color-link
title: 색에만 기대지 않는 링크
wcag: 1.4.1
level: A
principle: 인식
kwcag: 5.4.1 색에 무관한 콘텐츠 인식
severity: moderate
affects: 색각,저시력
understanding: https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html
act: 
---

## 누가 왜 불편한가

색을 구분하기 어려운 사용자는 색만 다른 링크를 본문과 구별하지 못해 누를 수 있다는 사실을 모릅니다.

## 무엇을 보나

문장 안에 섞여 있는 링크.

## 코드가 정하는 것

밑줄, 테두리, 굵기 차이가 없고 주변 글자와의 명도 대비가 3:1보다 낮으면 실패입니다. W3C 기법 G183과 실패 사례 F73을 따릅니다.

## Agent가 정하는 것

없음.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| color-only | fail | 코드 | 주변 글자와 색만 다르고 그 차이도 3:1 미만이다 | 문장 속 링크를 색으로만 구분했습니다 | 링크에 밑줄을 넣으세요. |
