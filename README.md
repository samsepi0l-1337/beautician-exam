# 미용사 필기 문제풀이

`data/concepts.json`에서 중과목 이름이나 키를 바꿨다면, 아래 명령으로 문제풀이용
`data/quiz-labels.json`도 다시 생성한 뒤 두 파일을 함께 커밋합니다.
학습 페이지는 기존 개념 원본을 그대로 사용합니다.

```sh
node scripts/generate-quiz-labels.cjs
node --test
```
