# The page is written

:::run Write the page
```sh
cat > a.md <<'EOF'
:::tip
Hello
:::
EOF
```
:::

:::run Write another
cat > b.md <<'EOF'
```sh
just try
```
EOF
:::

:::run Test it
~~~sh
# the tests
$ just test
12 passed
~~~
:::

:::ask Ship it?
- Now | Today.
- Later | On Monday.
:::
