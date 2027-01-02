# Java Coding style

- We use the [Java Coding
  Style](https://www.oracle.com/technetwork/java/codeconvtoc-136057.html).
  Quick summary:

  - FirstLetterUpperCase for class names.

  - camelCase for method and variable names.

  - One declaration per line:

    ```java
    int x, y; // this is BAD!
    int a;    // split it over
    int b;    // two lines
    ```

- Braces should be placed like so (generally, opening braces on same
  line, closing braces on a new line):

  ```java
  public void func(int arg) {
      if (arg != 0) {
          while (arg > 0) {
              arg--;
          }
      } else {
          arg++;
      }
  }
  ```

- Places we differ from the Java coding style:

  - Start class variable names with 'm' prefix (e.g.
    mSomeClassVariable) and static variables with 's' prefix (e.g.
    sSomeStaticVariable)

  - `import` statements:

    - Avoid wildcard imports such as `import java.util.*;`.
    - Separate import groups with a blank line. Put `org.mozilla.*` first,
      followed by `com.*`, `net.*`, other `org.*` packages, and `java.*`.
    - Within each import block, alphabetize import names with
      uppercase before lowercase. For example, `com.example.Foo` is
      before `com.example.bar`

  - 4-space indents.

  - Spaces, not tabs.

  - Aim for 100 characters per line. Use a fixed indent for continuation
    lines so that changing an identifier does not require realigning the
    rest of the expression.
