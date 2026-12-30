---
id: zoom
title: 화면 확대
wcag: 1.4.4
level: AA
principle: 인식
kwcag: 
severity: critical
affects: 저시력
understanding: https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html
act: b4f0c3
---

## 누가 왜 불편한가

저시력 사용자는 화면을 확대해서 읽습니다. 확대를 막으면 작은 글자를 읽을 방법이 없습니다.

## 무엇을 보나

`<meta name="viewport">`의 `content`.

## 코드가 정하는 것

`user-scalable=no`이거나 `maximum-scale`이 2보다 작으면 실패입니다.

## Agent가 정하는 것

없음.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| blocked | fail | 코드 | 확대를 막았거나 2배 미만으로 제한했다 | 모바일에서 화면을 확대할 수 없습니다 | viewport에서 user-scalable과 maximum-scale을 지우세요. |
