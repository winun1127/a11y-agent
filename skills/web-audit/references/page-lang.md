---
id: page-lang
title: 페이지의 기본 언어
wcag: 3.1.1
level: A
principle: 이해
kwcag: 7.1.1 기본 언어 표시
severity: serious
affects: 화면낭독기
understanding: https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html
act: b5c3f8 bf051a
---

## 누가 왜 불편한가

화면낭독기는 `lang`을 보고 발음을 고릅니다. 한국어 페이지를 영어로 표시하면 알아들을 수 없는 소리가 납니다.

## 무엇을 보나

`<html>`의 `lang`.

## 코드가 정하는 것

없거나 올바른 언어 태그가 아니면 실패입니다. 본문 글자의 절반 이상이 한글인데 `ko`가 아니거나, 한글이 거의 없는데 `ko`이면 실패입니다.

## Agent가 정하는 것

없음.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| missing | fail | 코드 | lang이 없거나 비어 있다 | 페이지의 언어가 표시되어 있지 않습니다 | <html>에 본문 언어를 lang으로 표시하세요. |
| invalid | fail | 코드 | 언어 태그가 아니다 | 언어 표시가 올바르지 않습니다 | ko, en처럼 정해진 언어 태그를 쓰세요. |
| mismatch | fail | 코드 | 본문의 언어와 다르다 | 표시한 언어와 본문의 언어가 다릅니다 | lang을 본문 언어로 바꾸세요. |
