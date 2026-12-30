---
id: page-title
title: 페이지 제목
wcag: 2.4.2
level: A
principle: 조작
kwcag: 6.4.2 제목 제공
severity: moderate
affects: 화면낭독기,인지
understanding: https://www.w3.org/WAI/WCAG22/Understanding/page-titled.html
act: 2779a5 c4a8a4
---

## 누가 왜 불편한가

화면낭독기는 페이지를 열면 제목부터 읽습니다. 탭을 여러 개 띄운 사용자도 제목으로 페이지를 찾습니다.

## 무엇을 보나

`<title>`.

## 코드가 정하는 것

없거나 비어 있으면 실패입니다.

## Agent가 정하는 것

제목과 본문의 큰 제목을 함께 보고, 제목만으로 어떤 페이지인지 알 수 있는지 고릅니다. 사이트 이름만 있어도 첫 화면이라면 충분합니다.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| empty | fail | 코드 | 제목이 없거나 비어 있다 | 페이지 제목이 없습니다 | 페이지 내용을 요약한 제목을 <title>에 적으세요. |
| generic | fail | Agent | ‘무제’, ‘index’처럼 내용을 알 수 없거나 본문과 관계없는 제목이다 | 제목만으로는 어떤 페이지인지 알 수 없습니다 | 페이지 내용과 사이트 이름을 함께 적으세요. |
| descriptive | pass | Agent | 제목으로 페이지의 주제나 사이트를 알 수 있다 |  |  |
