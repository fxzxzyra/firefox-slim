# Autocomplete

This document describes the autocomplete component. This is a mechanism to display a popup of suggested results when a user has partially filled in a text field. The autocomplete searches for results after each change is made to the value of the text field, and the popup will also appear if the user presses a cursor or tab key while a field is focused.

Autocomplete can be triggered in the browser chrome UI as well as in several cases for web pages, all managed by a single system with additional components tailored to each case to perform the specific search used to determine results.

Due to this need to work in several different contexts, some of the autocomplete components may seem a bit unweildly to the novice reader. Although there are some historical complexities that may no longer be needed, mainly the autocomplete handling needs to work both for web page fields, where the input field is in a different process than the autocomplete popup itself, as well as in browser UI fields.

You might also be interested in learning more about {doc}`address and credit card autofill </browser/extensions/formautofill/docs/index>`, which uses autocomplete, and is described separately.

## Autocomplete Types in the Browser UI

There are several autocomplete usages in the browser UI, for example, the autcomplete in the search field that can be optionally added to the main toolbar. If a text field in the browser UI wishes to participate in autocomplete, it needs to be based off of the `autocomplete-input` type defined in {searchfox}`autocomplete-input.js <toolkit/content/widgets/autocomplete-input.js>`. This will handle opening the popup based on various key events in a consistent way across autocomplete fields. Some of this work is performed by a separate {searchfox}`nsAutocompleteController <toolkit/components/autocomplete/nsAutoCompleteController.cpp>` object which is shared between browser UI and web page autocomplete.

Each type of autocomplete has a search component that is used to perform the actual search for results. Autocomplete search components have the contract id of the form `@mozilla.org/autocomplete/search;1?name=AAA` where `AAA` is a search type. The search type can be specified by the placing an `autocompletesearch` attribute on the text field. For example, assigning a value `search-autocomplete` will create the component `@mozilla.org/autocomplete/search;1?name=search-autocomplete`.

The autocomplete components implement the {searchfox}`nsIAutoCompleteSearch <toolkit/components/autocomplete/nsIAutoCompleteSearch.idl>` interface which contains a `startSearch` function to start a new search given a search term.

Multiple search types may be specified in the `autocompletesearch` attribute by separating them with spaces.

Note also that Thunderbird has some additional autocomplete search types that are used for searching address books and the like.

## How Autocomplete is Triggered

For autocomplete in the browser UI, the `autocomplete-input` gets the `nsAutoCompleteController` object - of which there is only one -- and this manages opening the popup, selecting values from the popup and filling in the input field when an item from the popup is selected.

For autocomplete in web pages, there is a separate form controller object. This form controller is implemeted in {searchfox}`nsFormFillController.cpp <toolkit/components/satchel/nsFormFillController.cpp>` and is the starting point where it is decided whether autocomplete and form fill apply to a particular form field. This component is loaded at application startup, and there is one of these form fill controllers per child process. This component is intended to be the equivalent to `autocomplete-input` for use in web pages, and is used because the real input field cannot be accessed from both the content and browser processes.

It is this form controller which conforms to the `nsIAutoCompleteSearch` interface and is implemented using the `@mozilla.org/autocomplete/search;1?name=form-fill-controller` component as described above. In this way, it operates similar to autocomplete in the browser UI using shared code.

The form controller listens for windows to be created by listening for the `chrome-event-target-created` observer notification. When a new page is loaded, it adds some event listeners (focus events, key events, mouse events) to the page which will be used to determine whether an autocomplete popop should be displayed in different circumstances.

In most circumstances, an autocomplete action begins when typing into an input field, or, by pressing the cursor or tab keys. For browser UI, this happens in event listeners within the `autocomplete-input` implementation. For web pages, this happens in the event listeners added within the {searchfox}`nsFormFillController <toolkit/components/satchel/nsFormFillController.cpp>`. An autocomplete popup can also trigger when clicking the mouse in a field.

A special case occurs for password fields as the autocomplete popup can be opened when the input field is focused without having to type into the field. This is done in the handling for the focus event in {searchfox}`nsFormFillController.cpp <toolkit/components/satchel/nsFormFillController.cpp>`. This is where changes would be made to determine whether a popup should be opened on different events. However, at this point, it has not been determined which type of autocomplete search is to be used, so any changes would be general to all autocomplete types. This is probably a good thing, so that the autocomplete behaviour is consistent across all types.

When a suitable key or mouse event occurs which should trigger a possible autocomplete, the form controller passes this on to `nsAutoCompleteController`.

The `nsFormFillController` and `nsAutoCompleteController` coordinate to determine whether an autocomplete popup should appear, where the former tends to focus more on the events related to the input field, and the latter tends to focus more on interacting with the autocomplete popup itself, but there is some overlap.

Note that both `nsFormFillController` and `nsAutoCompleteController` operate within the child process of the web page, and there is only one of each object per child process. For autocomplete in text boxes in the browser UI, there is a separate `nsAutoCompleteController` running in the browser process.

:::{container}
Some interfaces you might see being used within the formfill and autocomplete controllers and actors:

{searchfox}`nsIAutoCompleteInput <toolkit/components/autocomplete/nsIAutoCompleteInput.idl>`

: This is an abstraction around the input field that autocomplete might apply to. For browser UI, this is implemented directly by `autocomplete-input`. For form fill in web pages, this is implemented by the `nsFormFillController`.

{searchfox}`nsIAutoCompletePopup <toolkit/components/autocomplete/nsIAutoCompletePopup.idl>`

: This is an abstraction around the popup that appears for autocomplete. It is implemented by {searchfox}`autocomplete-popup.js <toolkit/content/widgets/autocomplete-popup.js>` for browser UI and supports displaying a number of different types of autocomplete rows. For form fill in web pages, it is implemented by the `AutoCompleteChild` actor which redirects through the process boundary to the actual popup also implemented by {searchfox}`autocomplete-popup.js <toolkit/content/widgets/autocomplete-popup.js>`.

{searchfox}`nsIAutoCompleteSearch <toolkit/components/autocomplete/nsIAutoCompleteSearch.idl>`

: This is an interface used to start and stop the search for specific results. Each search type will implement this to perform the search. For web pages, this is also implemented by the nsFormFillController.

{searchfox}`nsIAutoCompleteResult <toolkit/components/autocomplete/nsIAutoCompleteResult.idl>`

: This interface is implemented by search results. For the form controller, these are returned by `searchResultToAutoCompleteResult`. For other search types, the search is expected to return objects which implement `nsIAutoCompleteResult` directly.
:::

Here is an example code flow for a field on a web page:

1. The user focuses an \<input> text field. The form controller nsFormFillController looks to see if this is a password field. If not, it does some initialization to be ready for an autocomplete popup that could appear when the field is modified. This is done in {searchfox}`nsFormFillController::MaybeStartControllingInput <toolkit/components/satchel/nsFormFillController.cpp>`. If the field is a password field, the popup can appear directly on focus.
2. The user types into the field. The form controller calls into the autocomplete {searchfox}`nsAutocompleteController::HandleText <toolkit/components/autocomplete/nsAutoCompleteController.cpp>` method to determine when and how the popup should appear based on what was entered into the field. Note that the popup may already be visible and the user is continuing to type and further refine the results.
3. The autocomplete controller looks for a search component of the form `@mozilla.org/autocomplete/search;1?name=AAA` as described above. For web page form fill, this is back to the nsFormFillController which redirects to the AutoCompleteChild actor.
4. The AutoCompleteChild actor delegates the field search and result conversion to FormHistoryChild, as described in the {ref}`section on child actors<childactor>`.
5. The search results are supplied to the listener passed to {searchfox}`nsIAutoCompleteSearch::StartSearch <toolkit/components/autocomplete/nsIAutoCompleteSearch.idl>`. This listener is the autocomplete controller `nsAutocompleteController` which takes the results and uses them to display an autocomplete popup if needed.

To summarize, if you wish to modify the events which cause an autocomplete popup to show, you would need to modify the {searchfox}`autocomplete-input.js <toolkit/content/widgets/autocomplete-input.js>` for browser UI and the {searchfox}`nsFormController <toolkit/components/satchel/nsFormFillController.cpp>` for web page fields. The {searchfox}`nsAutocompleteController <toolkit/components/autocomplete/nsAutoCompleteController.cpp>` contains code which is shared between both.

## Autocomplete in Web Pages

The `FormHistory` actor pair supplies saved input history and local `<datalist>` suggestions:

- {searchfox}`toolkit/components/satchel/FormHistoryChild.sys.mjs`
- {searchfox}`toolkit/components/satchel/FormHistoryParent.sys.mjs`

For fields requesting WebAuthn credentials, the parent also obtains suggestions from `WebAuthnFeature`. Password fields and fields that previously held passwords are excluded from stored form history.

The `AutoComplete` actor pair connects these results to the browser-process popup:

- {searchfox}`toolkit/actors/AutoCompleteChild.sys.mjs`
- {searchfox}`toolkit/actors/AutoCompleteParent.sys.mjs`

(childactor)=

## Child Actor

`AutoCompleteChild` asks `FormHistoryChild.shouldSearchForAutoComplete(input)` whether the field requires a parent-process query. The child supplies field and credential metadata through `getAutoCompleteSearchOption(input)`.

`FormHistoryChild.searchResultToAutoCompleteResult(searchString, input, records)` combines returned records with local datalist options and produces an `nsIAutoCompleteResult`. Local options remain available when no history query is needed or the query fails. `stopSearch()` prevents canceled requests from notifying the autocomplete controller when their replies arrive.

## Parent Actor

`AutoCompleteParent` forwards the query to `FormHistoryParent.searchAutoCompleteEntries(searchString, options)` in the same browsing context. The parent enforces field eligibility, handles incremental history searches and adds WebAuthn suggestions when requested. The returned record object is passed back to `FormHistoryChild` for conversion.

## Formatting Results

Each result object contains a number of fields that may be displayed.

Result Object Fields:

```{eval-rst}

:label: the label that appears in the autocomplete dropdown
:value: the value that will be filled into the input field, which may be different than the label
:image: image to appear in the dropdown row
:style: a string name of the style that the row should be displayed in
:comment: a serialized JSON object containing additional properties that might be used by the row
```

The autocomplete popup supports around 10 or so different styles for rows to appear in, for example: "status" for status rows, and "autofill" for form fill items. Each style uses the label, image and comment in a different way. You can add more styles by adding an implementation to
{searchfox}`autocomplete-richlistitem.js <toolkit/content/widgets/autocomplete-richlistitem.js>` and then adding a corresponding reference within {searchfox}`autocomplete-popup.js <toolkit/content/widgets/autocomplete-popup.js>` to match.

By default, the "value" field will be filled into the textbox when the item is selected from the popup. However, if the comment field contains `fillMessageName` and `fillMessageData` properties, these can be used to send custom messages to the actor which implements the autocomplete. The message name must match the actor, for example a message name `FormAutofill:SaveAddress` will map to the FormAutofill actor which was described earlier. This allows custom actions to be performed when selecting items from the autocomplete popup. The actor's `onAutoCompleteEntrySelected` function will be used to implement this. This behaviour is used when you need a custom action to be performed when selecting an item. For example, to open a settings panel.

The form fill item also supports previewing an item when the user hovers the mouse over an item or selects an item with the cursor keys without pressing enter. This operates in a similar way but uses the `onAutoCompleteEntrySelected` function. Form Autofill uses this to temporaily highlight the value while the item is selected from the dropdown.

A autofilled textbox is generally highlighted in yellow. This is done by setting the `autofillstate` property of the \<input> element when the value is filled or previewed, and cleared when the user modifies the value.

## See Also

```{toctree}
:maxdepth: 1

/browser/extensions/formautofill/docs/index
```
