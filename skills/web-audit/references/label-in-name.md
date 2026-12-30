---
id: label-in-name
title: 보이는 이름과 읽히는 이름
wcag: 2.5.3
level: A
principle: 조작
kwcag: 6.5.3 레이블과 네임
severity: serious
affects: 음성 명령,화면낭독기
understanding: https://www.w3.org/WAI/WCAG22/Understanding/label-in-name.html
act: 2ee8b8
---

## 누가 왜 불편한가

음성으로 조작하는 사람은 화면에 보이는 글자를 그대로 말합니다. 코드 속 이름이 다르면 명령이 통하지 않습니다.

## 무엇을 보나

보이는 글자가 있으면서 `aria-label`이나 `aria-labelledby`로 이름을 따로 붙인 버튼과 링크.

## 코드가 정하는 것

띄어쓰기와 문장부호를 빼고 비교해, 코드 속 이름에 보이는 글자가 들어 있지 않으면 실패입니다.

## Agent가 정하는 것

없음.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| mismatch | fail | 코드 | 코드 속 이름에 보이는 글자가 없다 | 보이는 글자와 코드 속 이름이 다릅니다 | aria-label을 지우거나, 보이는 글자로 시작하게 고치세요. |
