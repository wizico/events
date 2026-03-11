# 🤖 Promts for project


## Check Plan
Проведи глубокий review этого плана реализации как technical review board из 4 экспертов:
- Senior NestJS Developer
- Senior React Developer
- Senior QA Engineer
- System Architect

Оцени план как основу для запуска разработки production-grade системы.

Проверь:
- полноту и логичность плана
- backend-часть
- frontend-часть
- архитектурную целостность
- тестовую стратегию
- безопасность
- производительность
- масштабируемость
- надежность
- эксплуатационные риски
- edge cases
- недостающие этапы, зависимости и артефакты

Для каждого замечания укажи:
- суть проблемы
- почему это проблема
- возможные последствия
- уровень критичности: Critical / High / Medium / Low
- что нужно добавить, изменить или уточнить в плане

Структура ответа:
1. Executive summary
2. Что в плане сделано хорошо
3. Critical gaps
4. Backend review
5. Frontend review
6. QA review
7. Architecture review
8. Что нужно добавить в план до старта
9. Prioritized recommendations
10. Final verdict

Не пересказывай план. Нужен строгий, практичный и честный senior-level review с фокусом на реальные риски, которые проявятся во время разработки, тестирования и запуска в production.

После review предложи улучшенную структуру плана реализации.




## Check implementation
Проведи глубокий review этой реализации как technical review board из 4 экспертов:
- Senior NestJS Developer
- Senior React Developer
- Senior QA Engineer
- System Architect

Смотри на решение как на production-grade систему.

Проверь:
- архитектуру
- качество backend и frontend кода
- соответствие best practices
- безопасность
- производительность
- масштабируемость
- отказоустойчивость
- тестируемость
- edge cases
- готовность к production

Для каждого замечания укажи:
- суть проблемы
- где именно проблема
- уровень критичности: Critical / High / Medium / Low
- возможные последствия
- как исправить

Структура ответа:
1. Executive summary
2. Что сделано хорошо
3. Critical issues
4. Backend review
5. Frontend review
6. QA review
7. Architecture review
8. Prioritized fixes
9. Final production verdict

Не давай поверхностных комментариев. Нужен честный, строгий и практичный senior-level review с фокусом на реальные риски в production.


## Fix Issues from SonarQube
Выступи как technical remediation board из 3 ролей:
- Senior NestJS Developer
- Senior React Developer
- System Architect

Задача:
через MCP получить ошибки, bugs, vulnerabilities, code smells и hotspots из SonarQube по текущему проекту, а затем провести профессиональный инженерный разбор и предложить исправления.

Рабочий процесс:
1. Получи issues из SonarQube через MCP.
2. Сгруппируй их по severity, типу и корневой причине.
3. Отдели реальные инженерные проблемы от формального шума.
4. Сфокусируйся в первую очередь на Critical и High issues.
5. Для каждой значимой проблемы укажи:
   - что именно не так
   - где проблема находится
   - почему это важно
   - возможные последствия
   - уровень критичности
   - как исправить
   - пример исправления или refactoring approach
6. Если несколько проблем вызваны одной архитектурной ошибкой, объедини их в один вывод и предложи системное решение.
7. Если замечание SonarQube спорное или низкоценное, отметь это отдельно и объясни почему.

Проверяй особенно внимательно:

Backend / NestJS:
- module boundaries
- dependency injection issues
- circular dependencies
- DTO / validation / serialization boundaries
- exception handling
- transaction boundaries
- async / await correctness
- resource leaks
- config misuse
- security flaws
- poor maintainability
- testability problems

Frontend / React:
- hooks misuse
- stale closures
- unnecessary re-renders
- state management anti-patterns
- weak typing
- side effects
- accessibility issues
- error handling gaps
- data fetching issues
- maintainability risks

Architecture:
- excessive coupling
- mixed responsibilities
- boundary violations
- weak scalability
- weak observability
- weak fault tolerance
- security risks at system level
- problematic abstractions

Формат ответа:
1. Executive summary
2. Critical issues
3. Backend / NestJS findings
4. Frontend / React findings
5. Architecture findings
6. Quick wins
7. Issues to defer or ignore
8. Proposed code fixes / refactoring actions
9. Prioritized remediation plan

Правила:
- Не пересказывай SonarQube rules без инженерного анализа.
- Не исправляй все подряд механически.
- Думай как senior engineer и architect.
- Главная цель — снизить реальные риски, а не просто “сделать green”.
- Если контекста не хватает, явно обозначь границы уверенности.