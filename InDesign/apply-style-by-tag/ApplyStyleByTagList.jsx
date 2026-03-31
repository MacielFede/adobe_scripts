/* ApplyStyleByTagList.jsx — InDesign ExtendScript
WHAT IT DOES
------------
Runs a list of Find/Change operations from a tab-delimited text file, in file order.
Typical use: replace placeholder tags (e.g. "<h1>") with spaces and apply paragraph or
character styles, or run GREP cleanups — same as the Find/Change panel, but driven by data.

WHEN YOU RUN IT
---------------
• Requires an open document.
• If the selection is text (or a text container), a dialog asks the scope: whole document,
  selected story, or selection only.
• If nothing is selected, or the selection is not text, the script searches the whole
  front document.

DATA FILE
---------
Default path is next to this script: FindChangeSupport/tags-list.txt (see myFindFile).
If that file is missing, InDesign prompts you to pick a file.
One rule per line. Lines must START with "text", "grep", or "glyph" (anything else is
skipped — use that for blank lines, section headers, or notes).

Each rule has four tab-separated fields, then an optional fifth for humans only:

1. Mode     — "text" | "grep" | "glyph" (which Find/Change flavor to use).
2. Find     — Object literal string for *find* preferences (e.g. findWhat:"...").
3. Change   — Object literal string for *change* preferences (e.g. changeTo, styles).
4. Options  — Object literal string for find/change options (footnotes, master pages, etc.).
5. Comment  — Optional description; the script does not read this column.

The script assigns those literals to the corresponding app.find* / app.change* /
app.findChange*Options.properties and runs changeText(), changeGrep(), or changeGlyph()
on your chosen scope.

EXAMPLES (tabs between fields)
------------------------------
Text: double hyphen → em dash
  text	{findWhat:"--"}	{changeTo:"^_"}	{includeFootnotes:true, includeMasterPages:true, includeHiddenLayers:true, wholeWord:false}	double dash to em dash

Text: find money-like text and apply a character style
  text	{findWhat:"^9^9.^9^9"}	{appliedCharacterStyle:"price"}	{includeFootnotes:true, includeMasterPages:true, includeHiddenLayers:true, wholeWord:false}	price style

GREP: backslashes in findWhat must be doubled (escaped for the JS string)
  grep	{findWhat:"\\s+"}	{changeTo:" "}	{includeFootnotes:true, includeMasterPages:true, includeHiddenLayers:true, wholeWord:false}	collapse spaces

METACHARACTERS
--------------
For "text" mode, use InDesign text search metacharacters in findWhat/changeTo (see InDesign help).

MORE HELP
---------
InDesign scripting: https://www.adobe.com/devnet/indesign/sdk.html
*/
main();
function main() {
  var myObject;
  //Make certain that user interaction (display of dialogs, etc.) is turned on.
  app.scriptPreferences.userInteractionLevel =
    UserInteractionLevels.interactWithAll;
  if (app.documents.length > 0) {
    if (app.selection.length > 0) {
      switch (app.selection[0].constructor.name) {
        case "InsertionPoint":
        case "Character":
        case "Word":
        case "TextStyleRange":
        case "Line":
        case "Paragraph":
        case "TextColumn":
        case "Text":
        case "Cell":
        case "Column":
        case "Row":
        case "Table":
          myDisplayDialog();
          break;
        default:
          //Something was selected, but it wasn't a text object, so search the document.
          myApplyStyleByTagList(app.documents.item(0));
      }
    } else {
      //Nothing was selected, so simply search the document.
      myApplyStyleByTagList(app.documents.item(0));
    }
  } else {
    alert("No documents are open. Please open a document and try again.");
  }
}
function myDisplayDialog() {
  var myObject;
  var myDialog = app.dialogs.add({ name: "ApplyStyleByTagList" });
  with (myDialog.dialogColumns.add()) {
    with (dialogRows.add()) {
      with (dialogColumns.add()) {
        staticTexts.add({ staticLabel: "Search Range:" });
      }
      var myRangeButtons = radiobuttonGroups.add();
      with (myRangeButtons) {
        radiobuttonControls.add({
          staticLabel: "Document",
          checkedState: true,
        });
        radiobuttonControls.add({ staticLabel: "Selected Story" });
        if (app.selection[0].contents != "") {
          radiobuttonControls.add({
            staticLabel: "Selection",
            checkedState: true,
          });
        }
      }
    }
  }
  var myResult = myDialog.show();
  if (myResult == true) {
    switch (myRangeButtons.selectedButton) {
      case 0:
        myObject = app.documents.item(0);
        break;
      case 1:
        myObject = app.selection[0].parentStory;
        break;
      case 2:
        myObject = app.selection[0];
        break;
    }
    myDialog.destroy();
    myApplyStyleByTagList(myObject);
  } else {
    myDialog.destroy();
  }
}
function myApplyStyleByTagList(myObject) {
  var myFindType;
  myFindChangeFile, myResult;
  var myFindChangeArray, myFindPreferences, myChangePreferences;
  var myFindChangeFile = myFindFile("tags-list.txt");
  if (myFindChangeFile != null) {
    myFindChangeFile = File(myFindChangeFile);
    var myResult = myFindChangeFile.open("r", undefined, undefined);
    if (myResult == true) {
      //Loop through the find/change operations.
      do {
        myLine = myFindChangeFile.readln();
        //Ignore comment lines and blank lines.
        if (
          myLine.substring(0, 4) == "text" ||
          myLine.substring(0, 4) == "grep" ||
          myLine.substring(0, 5) == "glyph"
        ) {
          myFindChangeArray = myLine.split("\t");
          //The first field in the line is the findType string.
          myFindType = myFindChangeArray[0];
          //The second field in the line is the FindPreferences string.
          myFindPreferences = myFindChangeArray[1];
          //The second field in the line is the ChangePreferences string.
          myChangePreferences = myFindChangeArray[2];
          //The fourth field is the range--used only by text find/change.
          myFindChangeOptions = myFindChangeArray[3];
          switch (myFindType) {
            case "text":
              myFindText(
                myObject,
                myFindPreferences,
                myChangePreferences,
                myFindChangeOptions
              );
              break;
            case "grep":
              myFindGrep(
                myObject,
                myFindPreferences,
                myChangePreferences,
                myFindChangeOptions
              );
              break;
            case "glyph":
              myFindGlyph(
                myObject,
                myFindPreferences,
                myChangePreferences,
                myFindChangeOptions
              );
              break;
          }
        }
      } while (myFindChangeFile.eof == false);
      myFindChangeFile.close();
    }
  }
}

function myFindText(
  myObject,
  myFindPreferences,
  myChangePreferences,
  myFindChangeOptions
) {
  //Reset the find/change preferences before each search.
  app.changeTextPreferences = NothingEnum.nothing;
  app.findTextPreferences = NothingEnum.nothing;
  var myString =
    "app.findTextPreferences.properties = " + myFindPreferences + ";";
  myString +=
    "app.changeTextPreferences.properties = " + myChangePreferences + ";";
  myString +=
    "app.findChangeTextOptions.properties = " + myFindChangeOptions + ";";
  app.doScript(myString, ScriptLanguage.javascript);
  myFoundItems = myObject.changeText();
  //Reset the find/change preferences after each search.
  app.changeTextPreferences = NothingEnum.nothing;
  app.findTextPreferences = NothingEnum.nothing;
}
function myFindGrep(
  myObject,
  myFindPreferences,
  myChangePreferences,
  myFindChangeOptions
) {
  //Reset the find/change grep preferences before each search.
  app.changeGrepPreferences = NothingEnum.nothing;
  app.findGrepPreferences = NothingEnum.nothing;
  var myString =
    "app.findGrepPreferences.properties = " + myFindPreferences + ";";
  myString +=
    "app.changeGrepPreferences.properties = " + myChangePreferences + ";";
  myString +=
    "app.findChangeGrepOptions.properties = " + myFindChangeOptions + ";";
  app.doScript(myString, ScriptLanguage.javascript);
  myObject.changeGrep();
  //Reset the find/change grep preferences after each search.
  app.changeGrepPreferences = NothingEnum.nothing;
  app.findGrepPreferences = NothingEnum.nothing;
}

function myFindGlyph(
  myObject,
  myFindPreferences,
  myChangePreferences,
  myFindChangeOptions
) {
  //Reset the find/change glyph preferences before each search.
  app.changeGlyphPreferences = NothingEnum.nothing;
  app.findGlyphPreferences = NothingEnum.nothing;
  var myString =
    "app.findGlyphPreferences.properties = " + myFindPreferences + ";";
  myString +=
    "app.changeGlyphPreferences.properties = " + myChangePreferences + ";";
  myString +=
    "app.findChangeGlyphOptions.properties = " + myFindChangeOptions + ";";
  app.doScript(myString, ScriptLanguage.javascript);
  myObject.changeGlyph();
  //Reset the find/change glyph preferences after each search.
  app.changeGlyphPreferences = NothingEnum.nothing;
  app.findGlyphPreferences = NothingEnum.nothing;
}

function myFindFile(myFilePath) {
  var myScriptFile = myGetScriptPath();
  var myScriptFile = File(myScriptFile);
  var myScriptFolder = myScriptFile.path;
  myFilePath = myScriptFolder + myFilePath;
  if (File(myFilePath).exists == false) {
    //Display a dialog.
    myFilePath = File.openDialog(
      "Choose the file containing your find/change list"
    );
  }
  return myFilePath;
}
function myGetScriptPath() {
  try {
    myFile = app.activeScript;
  } catch (myError) {
    myFile = myError.fileName;
  }
  return myFile;
}
