---
id: keyboard
title: 키보드 조작
wcag: 2.1.1
level: A
principle: 조작
kwcag: 6.1.1 키보드 사용 보장
severity: critical
affects: 키보드,화면낭독기
understanding: https://www.w3.org/WAI/WCAG22/Understanding/keyboard.html
act: 
---

## 누가 왜 불편한가

마우스를 쓰지 못하는 사람은 Tab, Enter, 화살표 키로 화면을 조작합니다. 마우스로만 열리는 메뉴는 이들에게 없는 것과 같습니다.

## 무엇을 보나

클릭하면 반응하지만 초점을 받지 않는 요소, 그리고 메뉴·선택 상자·대화상자처럼 여러 단계로 조작하는 요소.

## 코드가 정하는 것

클릭 동작이 있는데 초점을 받을 수 없는 요소는 직접 눌러 봅니다. 화면이 바뀌면 실패입니다. 바뀌지 않으면 보고하지 않습니다.

## Agent가 정하는 것

초점을 받는 메뉴·선택 상자·대화상자를 마우스와 키보드로 각각 조작해 보고 결론을 냅니다. 절차는 `skills/keyboard/SKILL.md`에 있습니다. 실험 기록이 뒷받침하지 않는 결론은 코드가 돌려보냅니다.

## 판정 사유

| 사유 | 결과 | 판정 | 기준 | 보고서 제목 | 고치는 방법 |
| --- | --- | --- | --- | --- | --- |
| not-focusable | fail | 코드 | 눌러 보니 화면이 바뀌는데 초점을 받을 수 없다 | 마우스로만 누를 수 있습니다 | <button>이나 <a href>로 바꾸세요. |
| mouse-only | fail | Agent | 초점은 받지만 Enter, Space, 화살표로는 열리지 않고 마우스로는 열린다 | 초점은 가지만 키보드로 열리지 않습니다 | mousedown 대신 click 이벤트를 쓰거나 Enter와 Space 처리를 더하세요. |
| cannot-close | fail | Agent | 키보드로 열었지만 키보드로 닫거나 빠져나올 수 없다 | 키보드로 닫을 수 없습니다 | 닫기를 <button>으로 만들고 Esc로도 닫히게 하세요. |
| operable | pass | Agent | 키보드만으로 열고, 쓰고, 닫을 수 있다 |  |  |
| undecided | cantTell | Agent | 실험으로 결론을 낼 수 없다 | 키보드 조작을 끝까지 확인하지 못했습니다 | 키보드로 직접 열고 닫아 보세요. |
