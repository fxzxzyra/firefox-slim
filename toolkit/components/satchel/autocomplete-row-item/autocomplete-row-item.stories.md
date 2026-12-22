# Autocomplete Row Item

`autocomplete-row-item` displays a suggestion in the browser's autocomplete
popup. Form history, datalist entries, search suggestions and passkeys use this
row. It displays a label, an optional description and an optional icon.
The popup controller handles selecting and accepting suggestions.

The component lives inside the XUL `richlistbox` that backs the autocomplete
popup. It is not intended for general lists or in-content menus.

## Properties

- `label`: the text displayed in the row.
- `description`: optional text below the label.
- `value`: the suggestion's value, exposed to the popup controller.
- `icon`: optional icon URL.
- `secondaryAction`: an optional form-history deletion action with an `action`
  callback, an accessible `label` and an optional `tooltip`.
- `selected`, `pointerselected` and `subfocused`: interaction state managed by
  the popup controller.

## Using the component

```js
import "chrome://global/content/autocomplete-row-item/autocomplete-row-item.mjs";

const row = document.createElement("autocomplete-row-item");
row.label = "saved search";
row.value = "saved search";
row.icon = "chrome://browser/skin/history.svg";
row.secondaryAction = {
  label: "Delete saved search from form history",
  tooltip: "Delete",
  action: () => removeEntry(row.value),
};
```

The optional action appears as a delete button. Clicking it preserves the
input's focus so deleting a suggestion does not dismiss the popup. The popup
also supports reaching and activating this action from the keyboard.

When reusing a row for a suggestion without a delete action, assign
`secondaryAction = null` so the previous suggestion's action is removed.
